import { lintSow, parseSow, parseTldr, LIMITS } from './sow-lint.mjs';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── example SOWs (also used by the approval challenge) ───────── */

const SOW_GOOD = `# LoRA adapters at startup

## TL;DR

**Goal:** Serve customers' fine-tuned variants by loading LoRA adapters when the inference server starts.

**Context:** Our Rust inference stack serves one base model, fast and cheap. Customers want their fine-tunes served too, without us running a second fleet.

**In:**
- Load adapters listed in config at startup.
- Each request picks an adapter by name.

**Out:**
- No training or fine-tuning: that is a separate product.
- No hot-reload while the server runs.

## Decisions

- This amends Purpose: "serve one base model" becomes "serve a base model and its adapters". Accepted by the README's owner.
- Adapters are safetensors files on local disk.
- An unknown adapter name is a 400, never a silent fallback to the base model.

## Done when

- p50 latency with an adapter is within 5% of the base model.
- How it works describes adapter loading and the config key.

## Plan

1. Config key and loader, with tests.
2. Per-request adapter selection in the router.
3. Bench against base and update the README.
`;

const SOW_BLOATED = `# LoRA improvements

## Background

As discussed in the design review last week (see docs/lora-design-v3.md and the thread in #inference-eng), we have been thinking for a while about how we might approach serving fine-tuned variants of our models. There are many considerations, including memory pressure, cold-start latency, the eventual multi-tenant story, and how this interacts with the batching work that is still partly in flight. Several people have expressed opinions and we have tried to capture most of them in the linked doc, although some of the later comments have not been folded in yet.

Historically, the inference server was designed around a single base model, and a lot of the code assumes that the weights are immutable for the lifetime of the process. The router, the batcher and the KV cache all make this assumption in slightly different ways, which is part of why we think a router refactor should come first. It is also worth noting that the original authors of the batcher have moved to other teams, so some of the context here is reconstructed from commit messages and old Slack threads rather than from first-hand knowledge.

## TL;DR

We want to improve LoRA support across the stack. This SOW covers adapter loading, hot-swapping adapters at runtime, an integration with the training pipeline so that newly trained adapters show up automatically, a new eval harness for comparing adapters, and some refactoring of the router that we have wanted to do for a while anyway. It also lays the groundwork for future multi-tenant adapter work, which we expect to pick up next quarter. See the background section above and the linked design doc for the full rationale, the alternatives we considered, the people we consulted, and the open questions that remain, several of which we expect to resolve during implementation.

## Approach

We will start by refactoring the router so that it no longer assumes a single set of weights. Once that is done, adapter loading becomes a fairly mechanical change, although we will need to decide on a file format and a configuration story. Hot-swapping is more involved: we will need some form of reference counting so that in-flight requests keep their adapter alive while a new one is loaded. The training integration depends on work the training team is planning, so the timeline there is uncertain. The eval harness is somewhat independent and could be picked up by anyone with spare cycles.

## Alternatives considered

We considered running a separate fleet per fine-tuned model, which is simple but expensive and does not scale past a handful of customers. We also considered merging adapters into the base weights offline and serving each merged model as its own deployment, which keeps the server unchanged but multiplies storage and makes rollouts slower. A third option was to adopt an off-the-shelf serving framework that already supports adapters, but that would mean giving up the latency work we have done over the last year, and the team was not enthusiastic about that. After some discussion, the consensus (though not unanimous) was that native adapter support in our own server is the right long-term direction, provided we can keep the base-model path fast for customers who do not use adapters.

## Risks

There is a risk that the router refactor takes longer than expected, given how much implicit state it carries. There is also a risk that memory pressure from many resident adapters degrades latency for customers who never use adapters at all. We will monitor this closely.

## Plan

1. Refactor the router.
2. Loading.
3. Hot-swap.
4. Training integration.
5. Eval harness.

## Open questions

- Do we want safetensors or our own format?
- Who owns the eval harness long term?
`;

/* ───────── nav, theme, copy ───────── */

const nav = $('.nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });

$('#theme').addEventListener('click', () => {
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
  const next = dark ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('sassy-theme', next);
  dispatchEvent(new Event('themechange'));
});

const toast = h('div', { class: 'toast', role: 'status' });
document.body.append(toast);
function say(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(say.t);
  say.t = setTimeout(() => toast.classList.remove('show'), 1600);
}
$$('[data-copy-from]').forEach((b) =>
  b.addEventListener('click', async () => {
    const src = document.getElementById(b.dataset.copyFrom);
    const text = 'value' in src && src.tagName === 'TEXTAREA' ? src.value : src.innerText;
    try { await navigator.clipboard.writeText(text.trim() + '\n'); say('Copied'); } catch { say('Copy failed'); }
  }));

const sections = $$('main > section[id]');
const navLinks = new Map($$('.nav nav a').map((a) => [a.getAttribute('href').slice(1), a]));
{
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      navLinks.forEach((a) => a.classList.remove('active'));
      navLinks.get(e.target.id)?.classList.add('active');
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((s) => io.observe(s));
}

/* ───────── hero: drift ───────── */

{
  const canvas = $('#drift');
  const ctx = canvas.getContext('2d');
  const W = 640, H = 440, CY = 236, X0 = 48, X1 = 596;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  let mode = 'without', paths, docs, frame, raf, colors;
  const DOC_NAMES = ['NOTES.md', 'design-v2.md', 'TODO.md', 'ROADMAP.md', 'adr/0017.md', 'CHANGELOG.md', 'plan-FINAL.md', 'auth/README.md', '214 tickets'];
  const captions = {
    without: 'Every commit is reasonable. Together they wander off, and the stale docs pile up.',
    with: 'Each commit is checked against a README that is always true. Work stays on course, and nothing piles up.',
  };
  const readColors = () => {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    colors = { ink: v('--ink'), muted: v('--muted'), line: v('--line'), line2: v('--line-2'), accent: v('--accent'), bg: v('--bg'), surface: v('--surface'), good: v('--good'), bad: v('--bad'), soft: v('--accent-soft') };
  };
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function reset() {
    seed = 7 + Math.floor(Math.random() * 1000);
    frame = 0;
    paths = Array.from({ length: 6 }, (_, i) => ({ pts: [{ x: X0, y: CY }], y: CY, vy: (i - 2.5) * 0.06, dots: [] }));
    docs = [];
  }
  function step() {
    frame++;
    const x = X0 + frame * 1.6;
    if (x <= X1) {
      for (const p of paths) {
        if (mode === 'without') {
          p.vy += (rand() - 0.5) * 0.11;
          p.vy *= 0.995;
        } else {
          p.vy += (rand() - 0.5) * 0.11;
          p.vy += (CY - p.y) * 0.012;
          p.vy *= 0.86;
        }
        p.y += p.vy;
        if (p.y < 40) { p.y = 40; p.vy = Math.abs(p.vy) * 0.5; }
        if (p.y > H - 40) { p.y = H - 40; p.vy = -Math.abs(p.vy) * 0.5; }
        p.pts.push({ x, y: p.y });
        if (frame % 24 === 0) p.dots.push({ x, y: p.y, off: Math.abs(p.y - CY) });
      }
      if (mode === 'without' && frame % 30 === 12 && docs.length < 26) {
        const col = docs.length % 9;
        const row = Math.floor(docs.length / 9);
        docs.push({ name: DOC_NAMES[docs.length % DOC_NAMES.length], x: 30 + col * 66 + (rand() - .5) * 8, y: -20, ty: H - 22 - row * 20, r: (rand() - .5) * 0.18, born: frame });
      }
    } else if (frame > (X1 - X0) / 1.6 + 150) {
      reset();
    }
    for (const d of docs) d.y += (d.ty - d.y) * 0.08;
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, W, H);
    // grid
    ctx.strokeStyle = colors.line; ctx.lineWidth = 1;
    for (let gx = 40; gx < W; gx += 40) { ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, H); ctx.globalAlpha = .45; ctx.stroke(); }
    ctx.globalAlpha = 1;
    // corridor + README line
    if (mode === 'with') {
      ctx.fillStyle = colors.soft; ctx.globalAlpha = .7;
      ctx.fillRect(X0, CY - 26, X1 - X0, 52); ctx.globalAlpha = 1;
    }
    ctx.setLineDash([5, 6]); ctx.strokeStyle = mode === 'with' ? colors.accent : colors.line2; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(X0, CY); ctx.lineTo(X1, CY); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '600 11px Inter, sans-serif'; ctx.fillStyle = mode === 'with' ? colors.accent : colors.muted;
    ctx.textAlign = 'right'; ctx.fillText(mode === 'with' ? 'README · always true' : 'what you meant', X1, CY - 34);
    ctx.textAlign = 'left'; ctx.fillStyle = colors.muted; ctx.fillText('intent', X0 - 6, CY + 40);
    // target
    ctx.beginPath(); ctx.arc(X1, CY, 9, 0, Math.PI * 2); ctx.strokeStyle = colors.ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(X1, CY, 3, 0, Math.PI * 2); ctx.fillStyle = colors.ink; ctx.fill();
    // paths
    for (const p of paths) {
      const off = Math.abs(p.y - CY);
      ctx.strokeStyle = mode === 'with' ? colors.ink : off > 70 ? colors.bad : colors.ink;
      ctx.globalAlpha = mode === 'with' ? .75 : .55 + Math.min(off / 400, .35);
      ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
      ctx.beginPath();
      p.pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (const d of p.dots) {
        ctx.beginPath(); ctx.arc(d.x, d.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = colors.surface; ctx.fill();
        ctx.strokeStyle = mode === 'with' ? colors.accent : d.off > 70 ? colors.bad : colors.muted; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    // origin
    ctx.beginPath(); ctx.arc(X0, CY, 6, 0, Math.PI * 2); ctx.fillStyle = colors.accent; ctx.fill();
    // docs
    for (const d of docs) {
      ctx.save(); ctx.translate(d.x + 28, d.y); ctx.rotate(d.r);
      ctx.fillStyle = colors.surface; ctx.strokeStyle = colors.line2; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(-30, -9, 60, 18, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = colors.muted; ctx.font = '9.5px "JetBrains Mono", monospace'; ctx.textAlign = 'center';
      ctx.fillText(d.name, 0, 3.5, 54);
      ctx.restore();
    }
    // legend
    ctx.textAlign = 'right'; ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.fillStyle = colors.muted;
    const spread = Math.max(...paths.map((p) => Math.abs(p.y - CY)));
    ctx.fillText(`max drift ${Math.round(spread)}px${mode === 'without' ? ` · ${docs.length} stale docs` : ' · wip/ only'}`, W - 16, 30);
  }
  function loop() { step(); draw(); raf = requestAnimationFrame(loop); }
  function setMode(m) {
    mode = m;
    $$('.viz-toggle button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
    $('#drift-caption').textContent = captions[m];
    reset();
    if (reduced) { for (let i = 0; i < 345; i++) step(); draw(); }
  }
  $$('.viz-toggle button').forEach((b) => b.addEventListener('click', () => { setMode(b.dataset.mode); clearInterval(autoswitch); }));
  readColors();
  addEventListener('themechange', () => { readColors(); if (reduced) draw(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColors(); if (reduced) draw(); });
  setMode('without');
  let visible = true;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (reduced) return;
    if (visible && !raf) loop();
    else if (!visible && raf) { cancelAnimationFrame(raf); raf = null; }
  }).observe(canvas);
  // Alternate modes until the visitor picks one, so both stories get told.
  const autoswitch = reduced ? null : setInterval(() => { if (visible && frame > (X1 - X0) / 1.6 + 100) setMode(mode === 'with' ? 'without' : 'with'); }, 400);
}

/* ───────── two kinds of file ───────── */

{
  const T = {
    before: [
      { name: 'README.md', ico: '◧', kind: 'cruft', tag: 'stale', title: 'A README nobody trusts', text: 'Last touched fourteen months ago. It describes an architecture two rewrites old, so agents read it, believe it, and build on it.', fate: 'Rewritten: Purpose, Sassy core, Local rules, How it works. Always true.', rule: 'R1, R5' },
      { name: 'ROADMAP.md', ico: '◫', kind: 'cruft', tag: 'delete', title: 'Plans for a future that changed', text: 'A roadmap is a list of things that are not true yet. Agents can\'t tell it apart from things that are.', fate: 'Gone. Work that is real becomes a SOW. The rest wasn\'t real.', rule: 'Principle 3: document the present' },
      { name: 'TODO.md', ico: '◫', kind: 'cruft', tag: 'delete', title: '47 items, 9 of them done', text: 'A shadow tracker, out of date the moment it was written.', fate: 'Gone. Do it now, or write a SOW.', rule: 'Core: comments say why' },
      { name: 'NOTES.md', ico: '◫', kind: 'cruft', tag: 'delete', title: 'Thinking out loud, kept forever', text: 'Half-decisions and dead ends, with no way to tell which is which.', fate: 'Gone. Notes are a draft of a SOW. Write the SOW.', rule: 'Core: no documentation' },
      { name: 'CHANGELOG.md', ico: '◫', kind: 'cruft', tag: 'delete', title: 'History, by hand', text: 'Hand-maintained history drifts from the real history.', fate: 'Gone. `git log --grep "[SOW "` is the changelog.', rule: 'Core: commit titles' },
      { name: 'docs/', ico: '▸', kind: 'cruft', tag: 'fold', title: 'architecture.md, design-v2-FINAL.md…', text: 'Long prose summaries of code. Your agent can read the code itself, which is never out of date.', fate: 'Anything still true folds into How it works. The rest is deleted.', rule: 'Section 11, step 4' },
      { name: 'adr/0001…0023.md', ico: '·', indent: 1, kind: 'cruft', tag: 'delete', title: 'A decision archive', text: 'Twenty-three decisions, eleven of them reversed by later ones.', fate: 'Gone. Decisions live in the SOW that made them, then in git history. Rules that still hold live in the README.', rule: 'Principle 3: no decision archives' },
      { name: 'src/auth/README.md', ico: '◫', kind: 'cruft', tag: 'delete', title: 'A second README', text: 'Per-folder READMEs split the truth into pieces that drift apart.', fate: 'Gone. One product, one README.', rule: 'R1' },
      { name: 'src/', ico: '▸', kind: 'keep', tag: 'code', title: 'The code', text: 'The only complete, current description of what the system does.', fate: 'Kept. Agents read it directly.', rule: '' },
      { name: 'tests/', ico: '▸', kind: 'keep', tag: 'code', title: 'The tests', text: 'Executable claims about behavior. They fail when they drift.', fate: 'Kept.', rule: '' },
      { name: 'Tracker: 214 open tickets', ico: '◎', kind: 'cruft', tag: 'close', title: 'A second source of truth, outside the repo', text: 'Tickets describe work the code can\'t see, and the code moves without them.', fate: 'Closed. `wip/` is the tracker. Empty means nothing is in flight.', rule: 'Section 3: wip/' },
    ],
    after: [
      { name: 'README.md', ico: '◧', kind: 'keep', tag: 'truth', title: 'The constitution', pre: '## Purpose\nServe a base model and its LoRA adapters,\nfast and cheap, from one fleet.\n\n## Sassy core 0.3: don\'t edit in place, override below\n(eight rules, pasted word for word)\n\n## Local rules\n1. Owner: the inference lead.\n2. p50 regressions over 5% block a merge. Why: …\n\n## How it works\n- Router (src/router.rs) picks an adapter per request…', text: 'Purpose, the Sassy core, Local rules, How it works. Readable in ten minutes. Every commit leaves it true.', rule: 'R1, R5' },
      { name: 'wip/', ico: '▾', kind: 'keep', tag: 'in flight', title: 'The tracker', text: 'Accepted SOWs whose work is in flight. One file per change. Empty means nothing is in flight.', rule: 'Section 3' },
      { name: '20261108-lora-improvements.md', ico: '◆', indent: 1, kind: 'keep sow', tag: 'SOW', title: 'One change, in flight', sow: true, text: 'A 20-second TL;DR for the approver, then decisions, success criteria and a plan for the agent. Deleted when the work lands.', rule: 'R2, R7, R9, R10' },
      { name: 'CLAUDE.md', ico: '◫', kind: 'keep', tag: '1 line', title: 'One instruction', pre: 'Read README.md.', text: 'Agent instruction files say one thing. Everything else lives in the README, where it is checked.', rule: 'Core: no documentation' },
      { name: 'src/', ico: '▸', kind: 'keep', tag: 'code', title: 'The code', text: 'Comments say why, never what. No commented-out code, no TODOs, no SOW references.', rule: 'Core: comments say why' },
      { name: 'tests/', ico: '▸', kind: 'keep', tag: 'code', title: 'The tests', text: 'Thresholds that matter become CI gates.', rule: '' },
    ],
  };
  const tree = $('#tree'), insp = $('#inspector'), foot = $('#tree-foot');
  let state = 'before';
  function show(item) {
    $$('#tree li').forEach((li) => li.classList.toggle('sel', li.dataset.name === item.name));
    insp.className = `inspector ${item.kind.split(' ')[0]}`;
    insp.innerHTML = '';
    insp.append(
      h('p', { class: 'path' }, `${item.ico} ${item.name}`),
      h('h3', {}, item.title),
      h('p', { html: inline(item.text) }),
    );
    if (item.pre) insp.append(h('pre', {}, item.pre));
    if (item.sow) {
      const f = parseTldr(parseSow(SOW_GOOD).sections['tl;dr']);
      insp.append(h('pre', {}, `Goal:    ${f.goal}\n\nContext: ${f.context}\n\nIn:\n${f.in}\n\nOut:\n${f.out}`));
    }
    if (item.fate) insp.append(h('p', { class: 'verdict-line', html: inline(item.fate) }));
    if (item.rule) insp.append(h('p', { class: 'rule' }, `See: ${item.rule}`));
  }
  function render() {
    tree.innerHTML = '';
    const items = T[state];
    items.forEach((it, i) => {
      const li = h('li', { class: it.kind, 'data-name': it.name, tabindex: '0', style: `animation-delay:${i * 35}ms` },
        it.indent ? h('span', { class: 'indent' }) : null,
        h('span', { class: 'ico' }, it.ico),
        h('span', { class: 'name' }, it.name),
        h('span', { class: 'tag' }, it.tag));
      li.addEventListener('click', () => show(it));
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(it); } });
      tree.append(li);
    });
    const prose = items.filter((i) => i.kind.includes('cruft')).length;
    foot.innerHTML = state === 'before'
      ? `<b>${prose} places</b> where the truth can hide. Click one to see where it goes.`
      : '<b>Two kinds of prose:</b> one README, one SOW per change. The rest is code.';
    show(items[state === 'before' ? 0 : 2]);
  }
  $$('.seg button').forEach((b) => b.addEventListener('click', () => {
    state = b.dataset.tree;
    $$('.seg button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    render();
  }));
  render();
}

/* ───────── lifecycle simulator ───────── */

{
  const ID = '20261108-lora-improvements';
  const good = lintSow(SOW_GOOD);
  const REF = `[SOW ${ID}]`;
  const STAGES = [
    ['Draft', 'its own diff'],
    ['Check', 'lint + review'],
    ['Accept', 'the human gate'],
    ['Build', 'a commit per phase'],
    ['Close', 'SOW deleted'],
  ];
  const BASE_LOG = [
    { sha: '7d03b11', t: 'Fix typo in an error message', old: true },
    { sha: 'a41c9e2', t: '[SOW 20261020-request-batching]  Close: criteria met, SOW deleted', old: true },
  ];
  const BASE_README = ['Serves one base model over HTTP.', 'Requests are batched every 5 ms (src/batch.rs).'];
  const main = [
    { stage: 0, title: 'Draft it as its own diff', text: 'Someone thinks hard about the change and writes the SOW. It goes up for review on its own. Drafts never land in the tree.', wip: { draft: true } },
    { stage: 1, title: 'Check it against the README', text: 'The linter checks the shape and the word limits. Review reads it against the README and every SOW in <code>wip/</code>. This one changes Purpose, so it is flagged as an amendment.', wip: { draft: true }, term: [{ cmd: 'npx sassy lint' }, { out: `✓ wip/${ID}.md  TL;DR ${good.stats.tldrWords}w ~${good.stats.tldrSeconds}s · SOW ${good.stats.sowWords}w` }], req: 'r9' },
    { stage: 2, title: 'A human accepts it', text: 'The approver reads the 20-second TL;DR, closes every open question and lands the SOW. Nothing else lands before this.', wip: { file: true }, log: [{ t: `${REF}  Accept SOW` }], req: 'r3' },
    { stage: 3, title: 'Build, phase 1', text: 'Agents execute. Each phase is one commit with a <code>[SOW &lt;id&gt;]</code> title, and each commit leaves the README true.', wip: { file: true }, log: [{ t: `${REF}  Load LoRA adapters at startup` }], readme: ['Adapters load at startup from the adapters key (src/lora.rs).'], req: 'r6' },
    { stage: 3, title: 'Build, phase 2', text: 'How it works changes in the same commit as the behavior. Revert the phase and its README change reverts with it.', wip: { file: true }, log: [{ t: `${REF}  Pick an adapter per request` }], readme: ['Requests name an adapter; unknown names are a 400.'], req: 'r5' },
    { stage: 4, title: 'Close: criteria met, SOW deleted', text: 'The final commit shows the success criteria were met and deletes the SOW. <code>wip/</code> is empty again: nothing in flight.', wip: { gone: true }, log: [{ t: `${REF}  Close: p50 within 3% of base, SOW deleted` }], req: 'r7' },
    { stage: 4, title: 'The SOW lives on in git', text: 'The file is gone, but one command finds every commit that delivered it. That is the whole archive.', wip: { gone: true }, term: [{ cmd: `git log --oneline -F --grep "${REF}"` }, { grep: true }] },
  ];
  const abandonAt = 3;
  const abandon = { stage: 4, abandon: true, title: 'Abandon, with a reason', text: 'Work stalls or the world changes. The SOW is deleted with <code>Abandoned: &lt;reason&gt;</code>. Phases that already landed stay described in the README, so nothing is left half-explained.', wip: { gone: true }, log: [{ t: `${REF}  Abandoned: upstream adapter format is changing` }], req: 'r7' };

  let path = main, i = 0, playing = null;
  const shaOf = (t) => {
    let x = 0;
    for (const c of t) x = (x * 31 + c.charCodeAt(0)) >>> 0;
    return x.toString(16).padStart(7, '0').slice(0, 7);
  };
  const stagesEl = $('#stages');
  STAGES.forEach(([n, s], k) => {
    const li = h('li', { class: k === 2 ? 'gate' : '', tabindex: '0' }, h('span', { class: 'lbl' }, n), h('small', {}, s));
    li.addEventListener('click', () => { stop(); path = main; i = main.findIndex((st) => st.stage === k); render(); });
    stagesEl.append(li);
  });

  function render() {
    const st = path[i];
    $$('#stages li').forEach((li, k) => {
      li.classList.toggle('current', k === st.stage);
      li.classList.toggle('done', k < st.stage);
      li.classList.toggle('abandon', k === 4 && !!st.abandon);
      $('.lbl', li).textContent = k === 4 && st.abandon ? 'Abandon' : STAGES[k][0];
    });
    $('#sim-step').textContent = `Step ${i + 1} of ${path.length}`;
    $('#sim-title').textContent = st.title;
    $('#sim-text').innerHTML = st.text + (st.req ? ` <a class="req-ref" href="#${st.req}">${st.req.toUpperCase()}</a>` : '');

    const wip = $('#pane-wip');
    wip.innerHTML = st.wip.file ? `<span class="file">◆ ${ID}.md</span>`
      : st.wip.gone ? `<span class="gone">${ID}.md</span> <span class="empty">· empty: nothing in flight</span>`
      : `<span class="empty">empty</span><span class="draft-chip">${ID}.md in review, not in the tree</span>`;

    const readme = [...BASE_README];
    const added = [];
    for (let k = 0; k <= i; k++) for (const r of path[k].readme || []) { readme.push(r); if (k === i) added.push(r); }
    $('#pane-readme').innerHTML = readme.map((r) => `<div class="readme-line${added.includes(r) ? ' added' : ''}"><span class="plus">${added.includes(r) ? '+' : '·'}</span>${esc(r)}</div>`).join('');

    const commits = [...BASE_LOG];
    for (let k = 0; k <= i; k++) for (const l of path[k].log || []) commits.push({ sha: shaOf(l.t), t: l.t, fresh: k === i });
    const fmt = (c) => `<div class="log-line${c.old ? ' old' : ''}"><span class="sha">${c.sha}</span> ${esc(c.t).replace(esc(REF), `<span class="ref">${esc(REF)}</span>`)}</div>`;
    let out;
    if (st.term) {
      out = st.term.map((l) => l.cmd ? `<div class="log-line"><span class="cmd">$ ${esc(l.cmd)}</span></div>`
        : l.grep ? commits.filter((c) => c.t.startsWith(REF)).reverse().map(fmt).join('')
        : `<div class="log-line lint-out">${esc(l.out)}</div>`).join('');
    } else {
      out = `<div class="log-line"><span class="cmd">$ git log --oneline</span></div>` + commits.slice().reverse().map(fmt).join('');
    }
    $('#pane-log').innerHTML = out;
    $('#sim-prev').disabled = i === 0 && path === main;
    $('#sim-next').disabled = i === path.length - 1;
    $('#sim-abandon').hidden = path !== main || i < 2 || i > abandonAt;
    $('#sim-play').textContent = playing ? '❚❚ Pause' : i === path.length - 1 ? '↺ Replay' : '▶ Play';
  }
  function stop() { clearInterval(playing); playing = null; }
  function next() { if (i < path.length - 1) { i++; render(); } else stop(); }
  $('#sim-next').addEventListener('click', () => { stop(); next(); });
  $('#sim-prev').addEventListener('click', () => {
    stop();
    if (path !== main && i === path.length - 1) { path = main; i = abandonAt; } else if (i > 0) i--;
    render();
  });
  $('#sim-abandon').addEventListener('click', () => {
    stop();
    path = [...main.slice(0, i + 1), abandon];
    i = path.length - 1;
    render();
  });
  $('#sim-play').addEventListener('click', () => {
    if (playing) { stop(); render(); return; }
    if (i === path.length - 1) { path = main; i = 0; }
    playing = setInterval(() => { next(); render(); }, 2600);
    render();
  });
  render();
}

/* ───────── the 20-second challenge ───────── */

{
  const doc = parseSow(SOW_GOOD);
  const f = parseTldr(doc.sections['tl;dr']);
  const list = (s) => `<ul>${s.split('\n').filter((l) => /^\s*-/.test(l)).map((l) => `<li>${inline(l.replace(/^\s*-\s*/, ''))}</li>`).join('')}</ul>`;
  $('#approval-title').textContent = doc.title;
  $('#approval-body').innerHTML = `
    <dt>Goal</dt><dd>${inline(f.goal)}</dd>
    <dt>Context</dt><dd>${inline(f.context)}</dd>
    <dt class="in">In</dt><dd>${list(f.in)}</dd>
    <dt class="out">Out</dt><dd>${list(f.out)}</dd>`;
  const ring = $('#clock-ring'), num = $('#clock-num'), verdict = $('#verdict'), card = $('#approval');
  const C = 2 * Math.PI * 19;
  let t0, timer, done;
  const placeholder = h('div', { class: 'approval-placeholder' }, 'A real SOW TL;DR appears here. You get 20 seconds.');
  card.before(placeholder);
  function finish(kind) {
    if (done) return;
    done = true;
    clearInterval(timer);
    const s = ((performance.now() - t0) / 1000).toFixed(1);
    $$('.approval-actions button').forEach((b) => (b.disabled = true));
    verdict.innerHTML = kind === 'timeout'
      ? 'Time\'s up. Under v0.1, that was most SOWs.'
      : kind === 'accept'
        ? `Accepted in <b>${s}s</b>. A real yes, not a rubber stamp. That is the v0.2 bar.`
        : `Sent back in <b>${s}s</b>. Also a real decision: you knew enough to say no.`;
    $('#challenge-start').textContent = 'Try again';
  }
  $('#challenge-start').addEventListener('click', () => {
    placeholder.hidden = true;
    card.hidden = false;
    done = false;
    verdict.textContent = '';
    $$('.approval-actions button').forEach((b) => (b.disabled = false));
    t0 = performance.now();
    clearInterval(timer);
    timer = setInterval(() => {
      const left = Math.max(0, 20 - (performance.now() - t0) / 1000);
      num.textContent = Math.ceil(left);
      ring.style.strokeDashoffset = String(C * (1 - left / 20));
      ring.style.stroke = left < 5 ? 'var(--bad)' : '';
      if (left <= 0) finish('timeout');
    }, 100);
  });
  $$('.approval-actions button').forEach((b) => b.addEventListener('click', () => finish(b.dataset.verdict)));
}

/* ───────── live linter ───────── */

{
  const editor = $('#editor');
  const presets = { good: SOW_GOOD, template: $('#sow-template').value, bloated: SOW_BLOATED };
  const KEY = 'sassy-lint-draft';
  editor.value = localStorage.getItem(KEY) || SOW_GOOD;

  function meter(el, words, limit, foot) {
    const pct = Math.min(100, (words / limit) * 100);
    el.classList.toggle('over', words > limit);
    el.classList.toggle('warn', words <= limit && words > limit * 0.85);
    $('.val', el).textContent = `${words} / ${limit} words`;
    $('.bar i', el).style.width = `${pct}%`;
    $('.meter-foot', el).textContent = foot;
  }
  function run() {
    const r = lintSow(editor.value);
    meter($('#m-tldr'), r.stats.tldrWords, LIMITS.tldrWords, `~${r.stats.tldrSeconds} s to read · the approver's whole budget is 20 s`);
    meter($('#m-sow'), r.stats.sowWords, LIMITS.sowWords, `~${r.stats.sowSeconds} s to read end to end`);
    const failing = r.checks.filter((c) => !c.ok).length;
    const v = $('#lint-verdict');
    v.className = `verdict-banner ${r.ok ? 'ok' : 'bad'}`;
    v.textContent = r.ok ? '✓ Ready for a 20-second review' : `✗ ${failing} check${failing === 1 ? '' : 's'} failing: not ready to accept`;
    $('#checks').innerHTML = r.checks.map((c) =>
      `<li class="${c.ok ? 'ok' : 'no'}"><span class="mark">${c.ok ? '✓' : '✗'}</span><span class="label">${esc(c.label)}</span><span class="detail">${esc(c.detail || '')}</span></li>`).join('');
    $$('.presets .chip').forEach((b) => b.classList.toggle('on', presets[b.dataset.preset] === editor.value));
  }
  let t;
  editor.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { localStorage.setItem(KEY, editor.value); run(); }, 60); });
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      editor.setRangeText('  ', editor.selectionStart, editor.selectionEnd, 'end');
      editor.dispatchEvent(new Event('input'));
    }
  });
  $$('.presets .chip').forEach((b) => b.addEventListener('click', () => {
    editor.value = presets[b.dataset.preset];
    localStorage.setItem(KEY, editor.value);
    run();
  }));
  run();
}

/* ───────── spec contents scrollspy ───────── */

{
  const links = new Map($$('#toc a').map((a) => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      links.forEach((a) => a.classList.remove('active'));
      links.get(e.target.id)?.classList.add('active');
    }
  }, { rootMargin: '-20% 0px -70% 0px' });
  $$('#spec-body h2[id]').forEach((el) => io.observe(el));
}

/* ───────── this repo's own SOW history ───────── */

{
  const data = JSON.parse($('#history-data').textContent || '[]');
  const groups = new Map();
  for (const c of data.slice().reverse()) {
    const m = /^\[SOW ([^\]]+)\]\s+(.*)$/.exec(c.s);
    if (!m) continue;
    if (!groups.has(m[1])) groups.set(m[1], []);
    groups.get(m[1]).push({ ...c, t: m[2] });
  }
  const list = $('#history-list');
  if (!groups.size) list.append(h('p', { class: 'dim' }, 'No SOW commits yet.'));
  for (const [id, cs] of [...groups].reverse()) {
    const last = cs[cs.length - 1].t;
    const state = /^Close/i.test(last) ? 'closed: criteria met' : /^Abandon/i.test(last) ? 'abandoned' : 'in flight';
    list.append(h('div', { class: 'hgroup' },
      h('h3', {}, id),
      h('p', { class: 'state' }, `${cs.length} commit${cs.length === 1 ? '' : 's'} · ${state}`),
      h('ol', {}, cs.map((c) => h('li', { class: /^Accept/i.test(c.t) ? 'accept' : /^(Close|Abandon)/i.test(c.t) ? 'close' : '' },
        h('span', { class: 'sha' }, c.h), c.t)))));
  }
}
