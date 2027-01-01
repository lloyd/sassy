import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKER, ask, believe, endpoint, material, needsCare, onceRead, onGoogleCloud, remember, render, review } from '../lib/review.mjs';

const src = '===== README.md =====\nThe default is 1.\n===== Diff =====\n-let min = 1;\n+let min = 3;\n';
const finding = (o = {}) => ({ kind: 'readme-drift', problem: 'The default is now 3.', evidence: [{ file: 'README.md', quote: 'The default is 1.' }, { file: 'a.js', quote: 'let min = 3;' }], ...o });
const reply = (...findings) => `\`\`\`json\n${JSON.stringify({ findings })}\n\`\`\``;

test('a model name picks its API, and a URL overrides it', () => {
  assert.equal(endpoint('claude-x').api, 'anthropic');
  assert.match(endpoint('gemini-x').url, /googleapis/);
  assert.match(endpoint('gpt-x').url, /openai\.com/);
  assert.deepEqual(endpoint('claude-x', { url: 'http://localhost:1/v1/' }), { api: 'openai', url: 'http://localhost:1/v1' });
  assert.equal(endpoint('m', { url: 'http://x', api: 'anthropic' }).api, 'anthropic');
  assert.throws(() => endpoint('m', { api: 'other' }));
});

test('only findings with real quotes are believed', () => {
  assert.equal(believe(reply(finding()), src).kept.length, 1);
  assert.equal(believe(reply(finding({ evidence: [{ file: 'README.md', quote: 'The default is 9.' }] })), src).dropped.length, 1);
  assert.equal(believe(reply(finding({ evidence: [] })), src).dropped.length, 1);
  assert.equal(believe(reply(finding({ kind: 'style' })), src).dropped.length, 1);
  assert.equal(believe(reply(finding({ evidence: [{ file: 'a.js', quote: 'let min = 3;' }] })), src).dropped.length, 1, 'drift must quote the README');
  assert.deepEqual(believe('{"findings": []}', src), { kept: [], dropped: [] });
  assert.throws(() => believe('Looks good to me!', src));
});

test('a comment cannot ping, link or load anything', () => {
  const md = render({ kept: [finding({ problem: 'Ask @ada, see [this](https://a.b) ![x](https://c.d/i.png) <img src=x>' })], dropped: [] }, { model: 'm' });
  assert.doesNotMatch(md, /@ada|https?:|<img|\]\(/);
});

test('long material says what was cut', () => {
  assert.match(material({ readme: 'r', sows: [], messages: 'm', diff: 'd'.repeat(50) }, 10), /cut: 40 more/);
});

test('both APIs are spoken, busy servers retried, and errors never show the key', async () => {
  const seen = [];
  const server = (...answers) => async (url, o) => { seen.push([url, o]); const [status, body] = answers.shift(); return new Response(JSON.stringify(body), { status }); };
  const o = { key: 'k-secret', system: 's', user: 'u', wait: 0 };
  assert.equal(await ask({ ...o, model: 'claude-x', fetchFn: server([529, {}], [200, { content: [{ type: 'text', text: 'hi' }] }]) }), 'hi');
  assert.equal(seen[0][1].headers['x-api-key'], 'k-secret');
  assert.equal(await ask({ ...o, model: 'gemini-x', fetchFn: server([200, { choices: [{ message: { content: 'yo' } }] }]) }), 'yo');
  assert.equal(seen[2][1].headers.authorization, 'Bearer k-secret');
  await assert.rejects(ask({ ...o, model: 'gemini-x', fetchFn: server([402, [{ error: { message: 'No credit.' } }]]) }), /answered 402: No credit\.$/);
  await assert.rejects(ask({ ...o, model: 'gpt-x', fetchFn: server([401, { error: 'no' }]) }), (e) => /401/.test(e.message) && !/k-secret/.test(e.message));
});

test('Google Cloud is reached with an identity from GitHub and no stored key', async () => {
  const provider = 'projects/123/locations/global/workloadIdentityPools/github/providers/sassy';
  const env = { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://github.test/token?v=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'job' };
  const seen = [];
  const server = (...answers) => async (url, o) => { seen.push([url, o]); const [status, body] = answers.shift(); return new Response(JSON.stringify(body), { status }); };
  const to = await onGoogleCloud(provider, 'gemini-x', { env, fetchFn: server([200, { value: 'who' }], [200, { access_token: 'short' }]) });
  assert.deepEqual(to, { model: 'google/gemini-x', key: 'short', api: 'openai', url: 'https://aiplatform.googleapis.com/v1/projects/123/locations/global/endpoints/openapi' });
  assert.equal(seen[0][0], `https://github.test/token?v=1&audience=${encodeURIComponent(`https://iam.googleapis.com/${provider}`)}`);
  assert.equal(seen[0][1].headers.authorization, 'Bearer job');
  assert.equal(JSON.parse(seen[1][1].body).subjectToken, 'who');
  assert.equal(JSON.parse(seen[1][1].body).audience, `//iam.googleapis.com/${provider}`);
  await assert.rejects(onGoogleCloud(provider, 'gemini-x', { env: {} }), /id-token: write/);
  await assert.rejects(onGoogleCloud('abracade', 'gemini-x', { env }), /google-cloud is projects/);
  await assert.rejects(onGoogleCloud(provider, 'gemini-x', { env, fetchFn: server([200, { value: 'who' }], [403, { error: 'not trusted' }]) }), (e) => /sign-in answered 403/.test(e.message) && !/who/.test(e.message));
});

test('some changes go straight to the stronger model, by the files they touch', () => {
  const base = { careful: ['server/', 'ios/store.toml', '*/migrations/', 'web/*.sql'], was: '# A\n\n## Purpose\n\nCounts.\n\n## How it works\n\nOne.\n', user: src };
  const why = (paths, is = base.was, user = src) => needsCare({ ...base, paths, is, user });
  assert.equal(why(['games/a.lua', 'README.md', 'observer/a.js', 'ios/store.toml.txt'], base.was.replace('One', 'Two')), '');
  for (const path of ['server/a.rs', 'ios/store.toml', 'x/y/migrations/1.sql', 'web/a/b.sql', '.github/workflows/ci.yml']) assert.equal(why(['a.js', path]), `it changes ${path}`);
  assert.match(why(['README.md'], base.was.replace('Counts', 'Counts all')), /purpose or rules/);
  assert.match(why(['a.js'], base.was, material({ readme: 'r', sows: [], messages: 'm', diff: 'd'.repeat(50) }, 10)), /too long/);
});

test('the first model decides alone only when it is sure that nothing is wrong', async () => {
  const sure = '{"findings": [], "hand_up": ""}';
  const asked = [];
  const read = (first, strong = reply(), why = '') => {
    asked.length = 0;
    return review({ model: 'big', first: 'small', why, system: 's', firstSystem: 'f', user: src, say: async (model, system) => {
      asked.push(`${model} ${system}`);
      const text = model === 'small' ? first : strong;
      if (text instanceof Error) throw text;
      return text;
    } });
  };
  assert.deepEqual(await read(sure), { model: 'small', why: '', kept: [], dropped: [] });
  assert.deepEqual(asked, ['small f']);
  const handed = [
    ['{"findings": [], "hand_up": "It moves money."}', /wasn't sure: It moves money/],
    ['{"findings": []}', /didn't say/],
    ['Looks good to me!', /couldn't be read/],
    [reply(finding()), /found something/],
    [reply(finding({ evidence: [] })), /found something/],
    [new Error('the model API answered 429: busy'), /couldn't be asked: .*429/],
  ];
  for (const [first, why] of handed) {
    const r = await read(first, reply(finding()));
    assert.match(r.why, why);
    assert.equal(r.model, 'big');
    assert.equal(r.kept.length, 1);
    assert.deepEqual(asked, ['small f', 'big s']);
  }
  assert.equal((await read(reply(finding()), reply())).kept.length, 0, 'only the stronger model reports');
  await read(sure, reply(), 'it changes server/a.rs');
  assert.deepEqual(asked, ['big s'], 'a careful change is read once');
  await assert.rejects(read(sure, new Error('the model API answered 403: cap'), 'x'), /403/);
  const alone = await review({ model: 'big', first: '', system: 's', user: src, say: async () => reply() });
  assert.deepEqual(alone, { model: 'big', why: '', kept: [], dropped: [] });
  assert.match(render({ kept: [], dropped: [] }, { model: 'big', why: 'it changes <b>@x', commit: 'abc' }), /abc, read by big because it changes &lt;b&gt;@\u200bx, checked/);
});

test('a change is read once, and never passes unread', () => {
  const a = 'a'.repeat(64), b = 'b'.repeat(64);
  const clean = remember(render({ kept: [], dropped: [] }, { model: 'm', commit: '1111111' }), a, true);
  const at = (o) => onceRead({ comment: clean, print: a, commit: '2222222', action: 'synchronize', ...o });
  for (const action of ['opened', 'reopened', 'ready_for_review']) {
    assert.equal(at({ comment: '', action }), null, 'finished and never read');
    assert.equal(at({ print: b, action }), null, 'finished again with other files');
  }
  for (const comment of ['', clean, `${MARKER}\n**Sassy review:** did not run on 1111111`]) {
    const pushed = at({ comment, print: b });
    assert.equal(pushed.ok, false);
    assert.ok(pushed.text.startsWith(MARKER));
    assert.match(pushed.text, /2222222 hasn't been read.*ready for review again/);
    assert.doesNotMatch(pushed.text, /no problems found|sassy-read/);
    assert.equal(at({ comment: pushed.text, print: b, action: 'ready_for_review' }), null, 'marked ready again');
  }
  const merged = at();
  assert.equal(merged.ok, true);
  assert.match(merged.text, /no problems found[\s\S]*<sub>2222222, read by m as 1111111, whose files are the same, checked/);
  const again = at({ comment: merged.text, commit: '3333333', action: 'ready_for_review' });
  assert.match(again.text, /<sub>3333333, read by m as 1111111, whose files are the same, checked/);
  assert.deepEqual(at({ comment: `${again.text}\n`, commit: '3333333' }), again, 'nothing to change the second time');
  assert.equal(at({ comment: remember(render({ kept: [finding()], dropped: [] }, { model: 'm', commit: '1111111', blocks: true }), a, false) }).ok, false, 'a finding that blocks still blocks');
  assert.equal(at({ comment: clean.replace(/<!-- sassy-read.*/, `${clean.match(/<!-- sassy-read.*/)[0]} and more`) }).ok, false, 'only the last line counts');
});
