// Shared by the CLI (bin/sassy.mjs) and the site, so it must stay dependency-free
// and free of Node APIs.

export const LIMITS = {
  goalWords: 25,
  contextWords: 40,
  minBullets: 1,
  maxBullets: 3,
  tldrWords: 100,
  sowWords: 600,
};

// 300 wpm is skim speed for plain prose; it makes 100 words = 20 seconds.
export const READ_WPM = 300;

export const ID_RE = /^(\d{4})(\d{2})(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const WORD_RE = /[\p{L}\p{N}]+(?:['’.\-][\p{L}\p{N}]+)*/gu;

export function countWords(text) {
  return (text.match(WORD_RE) || []).length;
}

export function readSeconds(words) {
  return Math.round((words / READ_WPM) * 60);
}

export function validId(id) {
  const m = ID_RE.exec(id);
  if (!m) return false;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === `${m[1]}-${m[2]}-${m[3]}`;
}

const norm = (s) => s.trim().toLowerCase().replace(/[^a-z0-9;]+/g, ' ').trim();

export function parseSow(src) {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const sections = [];
  let title = null;
  let cur = { name: '', lines: [] };
  let fenced = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (!fenced && /^#\s+\S/.test(line) && title === null) {
      title = line.replace(/^#\s+/, '').trim();
      continue;
    }
    if (!fenced && /^##\s+\S/.test(line)) {
      sections.push(cur);
      cur = { name: norm(line.replace(/^##\s+/, '')), heading: line.replace(/^##\s+/, '').trim(), lines: [] };
      continue;
    }
    cur.lines.push(line);
  }
  sections.push(cur);
  const byName = {};
  for (const s of sections) if (s.name) byName[s.name] = s.lines.join('\n');
  return { title, sections: byName, order: sections.filter((s) => s.name).map((s) => s.name) };
}

// Splits a TL;DR body into its bold-labelled fields: **Goal:** ... **Context:** ...
export function parseTldr(body) {
  const fields = {};
  const re = /\*\*\s*(goal|context|in|out)\s*:?\s*\*\*\s*:?/gi;
  const marks = [];
  let m;
  while ((m = re.exec(body))) marks.push({ key: m[1].toLowerCase(), start: m.index, end: re.lastIndex });
  marks.forEach((mk, i) => {
    const text = body.slice(mk.end, i + 1 < marks.length ? marks[i + 1].start : body.length).trim();
    if (!(mk.key in fields)) fields[mk.key] = text;
  });
  return fields;
}

function bullets(text) {
  return text
    .split('\n')
    .filter((l) => /^\s*(?:[-*+]|\d+[.)])\s+\S/.test(l))
    .map((l) => l.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim());
}

function sentences(text) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return 0;
  return flat.split(/(?<=[.!?])\s+(?=[A-Z0-9"“'(`*])/).filter((s) => countWords(s) > 0).length;
}

function isEmptyish(text) {
  const t = text.replace(/<!--[\s\S]*?-->/g, '').trim();
  return t === '' || /^[-*]?\s*(none\.?|n\/a)$/i.test(t);
}

const REQUIRED = [
  ['tl;dr', 'TL;DR'],
  ['decisions', 'Decisions'],
  ['done when', 'Done when'],
  ['plan', 'Plan'],
];

/**
 * Lints one SOW. Returns { ok, checks: [{id, label, ok, detail}], stats }.
 * Every check maps to R9 (shape) or R10 (limits) in spec/sassy.md.
 */
export function lintSow(src, { filename } = {}) {
  const checks = [];
  const add = (id, label, ok, detail = '') => checks.push({ id, label, ok: !!ok, detail });
  const doc = parseSow(src);
  const tldrBody = doc.sections['tl;dr'] ?? doc.sections['tldr'] ?? null;
  const f = tldrBody != null ? parseTldr(tldrBody) : {};

  if (filename != null) {
    const base = filename.split('/').pop().replace(/\.md$/, '');
    add('id', 'File is wip/YYYYMMDD-slug.md', validId(base) && /\.md$/.test(filename), base);
  }
  add('title', 'Has a # title', !!doc.title, doc.title || 'missing');
  add('tldr', 'Opens with ## TL;DR', tldrBody != null && doc.order[0]?.replace(/\s/g, '') === 'tl;dr',
    tldrBody == null ? 'missing' : doc.order[0] === 'tl;dr' ? '' : 'must be the first section');

  const goalWords = countWords(f.goal || '');
  const goalSentences = sentences(f.goal || '');
  add('goal', `Goal: one sentence, ≤ ${LIMITS.goalWords} words`,
    f.goal && goalSentences === 1 && goalWords <= LIMITS.goalWords,
    !f.goal ? 'missing **Goal:**' : `${goalWords} words, ${goalSentences} sentence${goalSentences === 1 ? '' : 's'}`);

  const ctxWords = countWords(f.context || '');
  add('context', `Context: restated, ≤ ${LIMITS.contextWords} words`,
    f.context && ctxWords > 0 && ctxWords <= LIMITS.contextWords,
    !f.context ? 'missing **Context:**' : `${ctxWords} words`);

  for (const key of ['in', 'out']) {
    const b = bullets(f[key] || '');
    const name = key === 'in' ? 'In' : 'Out';
    add(key, `${name}: ${LIMITS.minBullets}–${LIMITS.maxBullets} bullets`,
      b.length >= LIMITS.minBullets && b.length <= LIMITS.maxBullets,
      f[key] == null ? `missing **${name}:**` : `${b.length} bullet${b.length === 1 ? '' : 's'}`);
  }

  const tldrWords = countWords(tldrBody || '');
  add('tldr-words', `TL;DR ≤ ${LIMITS.tldrWords} words (20 s)`, tldrBody != null && tldrWords <= LIMITS.tldrWords,
    `${tldrWords} words, ~${readSeconds(tldrWords)} s`);

  for (const [key, label] of REQUIRED.slice(1)) {
    const body = doc.sections[key];
    add(key.replace(' ', '-'), `Has ## ${label}`, body != null && !isEmptyish(body), body == null ? 'missing' : isEmptyish(body) ? 'empty' : '');
  }

  const open = doc.sections['open questions'];
  add('open', 'No open questions', open == null || isEmptyish(open), open == null || isEmptyish(open) ? '' : 'close them before accepting');

  const sowWords = countWords(src);
  add('sow-words', `Whole SOW ≤ ${LIMITS.sowWords} words`, sowWords <= LIMITS.sowWords, `${sowWords} words`);

  return {
    ok: checks.every((c) => c.ok),
    checks,
    stats: { tldrWords, sowWords, tldrSeconds: readSeconds(tldrWords), sowSeconds: readSeconds(sowWords) },
    fields: f,
    title: doc.title,
  };
}
