// The AI review: what to send, how to reach a model, and which findings to
// believe. The model gets no tools, so all it can do is return text.

export const KINDS = {
  'readme-drift': 'README no longer true',
  'rule-broken': 'Breaks a rule',
  'off-sow': 'Outside its SOW',
  'not-done': 'SOW closed early',
  'needs-sow': 'Needs a SOW',
  'hidden-amendment': 'Unannounced rule change',
};

/** What an API's error says, without the JSON around it. */
function said(body) {
  let e;
  try { e = [JSON.parse(body)].flat()[0]; } catch { /* not JSON */ }
  return String(e?.error?.message ?? e?.error_description ?? body).slice(0, 300);
}

const NEEDS_README = new Set(['readme-drift', 'rule-broken']);
export const MARKER = '<!-- sassy-review -->';

/** Where a model lives, from its name. `url` overrides it, for gateways and local servers. */
export function endpoint(model, { url, api } = {}) {
  const known = /^claude/.test(model) ? ['anthropic', 'https://api.anthropic.com/v1']
    : /^gemini/.test(model) ? ['openai', 'https://generativelanguage.googleapis.com/v1beta/openai']
    : ['openai', 'https://api.openai.com/v1'];
  const kind = api || (url ? 'openai' : known[0]);
  if (!['anthropic', 'openai'].includes(kind)) throw new Error(`api is anthropic or openai, not ${kind}`);
  return { api: kind, url: (url || known[1]).replace(/\/+$/, '') };
}

/**
 * Where a Google Cloud project serves a Gemini model, and a key for it that lasts minutes.
 * GitHub vouches for the job, and `provider` is the full name of the workload identity
 * provider that trusts it, so no key is stored anywhere.
 */
export async function onGoogleCloud(provider, model, { env = process.env, fetchFn = fetch } = {}) {
  const project = /^projects\/(\d+)\/locations\/global\/workloadIdentityPools\/[\w-]+\/providers\/[\w-]+$/.exec(provider)?.[1];
  if (!project) throw new Error('google-cloud is projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>');
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL) throw new Error('GitHub gave this job no identity: its caller must grant id-token: write');
  const get = async (who, field, ...request) => {
    const r = await fetchFn(...request);
    if (!r.ok) throw new Error(`${who} answered ${r.status}: ${said(await r.text())}`);
    return (await r.json())[field];
  };
  const audience = `//iam.googleapis.com/${provider}`;
  const subjectToken = await get("GitHub's identity service", 'value',
    `${env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${encodeURIComponent(`https:${audience}`)}`,
    { headers: { authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  const key = await get("Google's sign-in", 'access_token', 'https://sts.googleapis.com/v1/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      audience, subjectToken,
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
      requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
      subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
      scope: 'https://www.googleapis.com/auth/cloud-platform',
    }),
  });
  return { model: `google/${model}`, key, api: 'openai', url: `https://aiplatform.googleapis.com/v1/projects/${project}/locations/global/endpoints/openapi` };
}

/** One request, no tools. Returns the model's text. */
export async function ask({ model, key, system, user, url, api, fetchFn = fetch, wait = 5000, used = (u) => console.error(`tokens used by ${model}: ${JSON.stringify(u)}`) }) {
  const to = endpoint(model, { url, api });
  const claude = to.api === 'anthropic';
  const headers = { 'content-type': 'application/json' };
  if (claude) Object.assign(headers, { 'x-api-key': key, 'anthropic-version': '2023-06-01' });
  else if (key) headers.authorization = `Bearer ${key}`;
  const body = claude
    ? { model, max_tokens: 16000, system, messages: [{ role: 'user', content: user }] }
    : { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
  for (let left = 3; ; left--) {
    const r = await fetchFn(`${to.url}/${claude ? 'messages' : 'chat/completions'}`, {
      method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000),
    });
    if (r.ok) {
      const j = await r.json();
      if (j.usage) used(j.usage);
      const text = claude ? j.content?.filter((c) => c.type === 'text').map((c) => c.text).join('') : j.choices?.[0]?.message?.content;
      if (!text) throw new Error('the model returned no text');
      return text;
    }
    if (left <= 1 || (r.status !== 429 && r.status < 500)) throw new Error(`the model API answered ${r.status}: ${said(await r.text())}`);
    await new Promise((done) => setTimeout(done, wait));
  }
}

const squash = (s) => String(s).replace(/\s+/g, ' ').trim();

/** The model's findings, split into those whose quotes are real and those dropped. */
export function believe(text, material) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  let list;
  try { list = JSON.parse(text.slice(a, b + 1)).findings; } catch { /* reported below */ }
  if (!Array.isArray(list)) throw new Error('the model did not return the JSON asked for');
  // Diff markers would break a quote that spans or starts a changed line.
  const hay = squash(material.replace(/^[+\- ]/gm, ''));
  const raw = squash(material);
  const real = (q) => squash(q).length >= 4 && (hay.includes(squash(q)) || raw.includes(squash(q)));
  const kept = [], dropped = [];
  for (const f of list.slice(0, 5)) {
    const ev = Array.isArray(f?.evidence) ? f.evidence.filter((e) => e && typeof e.quote === 'string') : [];
    const readme = ev.some((e) => e.file === 'README.md');
    const ok = KINDS[f?.kind] && typeof f.problem === 'string' && ev.length > 0 && ev.every((e) => real(e.quote)) && (!NEEDS_README.has(f.kind) || readme);
    (ok ? kept : dropped).push({ ...f, evidence: ev });
  }
  return { kept, dropped };
}

// Never left to the first model, in any project.
const CAREFUL = ['.github/workflows/'];
const before = (readme) => readme.split(/^## How it works$/m)[0];

/** Why a change goes straight to the stronger model, or '' when the first one may read it. */
export function needsCare({ paths, careful = [], was, is, user }) {
  const patterns = [...CAREFUL, ...careful].map((p) => [p, new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}${/[/*]$/.test(p) ? '' : '(/|$)'}`)]);
  for (const path of paths) {
    const hit = patterns.find(([, re]) => re.test(path));
    if (hit) return `it changes ${path}`;
  }
  if (before(was) !== before(is)) return "it changes the README's purpose or rules";
  return /^\[cut: \d+ more characters not shown\]$/m.test(user) ? 'it is too long to show whole' : '';
}

/** Why the first model's answer isn't enough, or '' when it is sure that nothing is wrong. */
export function handedUp(text, user) {
  let r, said;
  try {
    r = believe(text, user);
    said = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).hand_up;
  } catch { return "the first model's answer couldn't be read"; }
  if (r.kept.length + r.dropped.length) return 'the first model found something to look at';
  if (typeof said !== 'string') return "the first model didn't say that it was sure";
  return said.trim() && `the first model wasn't sure: ${said.trim().replace(/\.+$/, '')}`;
}

/**
 * The review: by `model` alone, or by `first` with `model` behind it. `say(model, system)` returns
 * a model's text. A first model that fails costs nothing but the saving.
 */
export async function review({ model, first, why = '', system, firstSystem, user, say }) {
  if (first && !why) {
    let text;
    try { text = await say(first, firstSystem); } catch (e) { why = `the first model couldn't be asked: ${e.message}`; }
    if (text !== undefined) why = handedUp(text, user);
    if (!why) return { model: first, why, kept: [], dropped: [] };
  }
  return { model, why, ...believe(await say(model, system), user) };
}

const READ = /\n<!-- sassy-read ([0-9a-f]{64}) (\d) -->\s*$/;
/** Remembers in a comment which files it is about, by `print`, and whether it passed. */
export const remember = (comment, print, ok) => `${comment}\n<!-- sassy-read ${print} ${ok ? 0 : 1} -->`;

/**
 * For a project that has a change read once, when it's finished: what to say in place of a review.
 * `comment` is the last one on the pull request and `action` what GitHub says just happened to it.
 * Null means that the change is finished and nobody has read it as it is now.
 */
export function onceRead({ comment, print, commit, action }) {
  const [, was, status] = READ.exec(comment) ?? [];
  if (was === print) {
    // The files are the same, as after a merge that touched none of them.
    const text = comment.replace(/<sub>(\w+), read by (.*?)(?: as (\w+), whose files are the same)?, checked against/, (all, last, who, first) => (last === commit ? all : `<sub>${commit}, read by ${who} as ${first ?? last}, whose files are the same, checked against`));
    return { text: text.trimEnd(), ok: status === '0' };
  }
  if (action !== 'synchronize') return null;
  return { ok: false, text: `${MARKER}\n**Sassy review:** ${commit} hasn't been read, because it was pushed after the pull request was marked ready. When the change is finished, turn the pull request into a draft and mark it ready for review again. It is read then, once.` };
}

/** The user message: every part labelled, long parts cut and said to be. */
export function material({ readme, sows, messages, diff }, limit = 600_000) {
  const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n)}\n[cut: ${s.length - n} more characters not shown]`);
  const part = (name, s) => `===== ${name} =====\n${s}\n`;
  return [
    part('README.md, after the change', cut(readme, 200_000)),
    ...(sows.length ? sows.map((s) => part(`${s.path}${s.deleted ? ', deleted by this change' : ''}`, s.text)) : [part('SOWs', 'No SOW is named by this change.')]),
    part('Commit messages, oldest first', cut(messages, 40_000)),
    part('Diff, oldest state to newest', cut(diff, limit)),
  ].join('\n');
}

// Model text goes into a comment, so it may not ping people, load images or add links.
const plain = (s) => squash(s).replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;')).replace(/@(?=\w)/g, '@\u200b').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\//g, '').slice(0, 600);
const code = (s) => `\`\` ${squash(s).replace(/`{2,}/g, '`').slice(0, 300)} \`\``;

export function render({ kept, dropped }, { model, why, commit, blocks = false } = {}) {
  const out = [MARKER];
  if (!kept.length) out.push('**Sassy review:** no problems found.');
  else {
    out.push(`**Sassy review:** ${kept.length} thing${kept.length === 1 ? '' : 's'} to look at.${blocks ? '' : ' This is advice and blocks nothing.'}`, '');
    kept.forEach((f, i) => {
      out.push(`${i + 1}. **${KINDS[f.kind]}.** ${plain(f.problem)}`);
      for (const e of f.evidence) out.push(`   - ${code(e.file)}: ${code(e.quote)}`);
      if (f.fix) out.push(`   - Fix: ${plain(f.fix)}`);
    });
  }
  out.push('', `<sub>${commit ? `${commit}, read by ` : ''}${plain(model)}${why ? ` because ${plain(why)}` : ''}, checked against quotes from the change${dropped.length ? `; ${dropped.length} finding${dropped.length === 1 ? '' : 's'} dropped for quoting text that isn't there` : ''}.</sub>`);
  return out.join('\n');
}
