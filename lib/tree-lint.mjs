// Checks on the README, the code's comments and commit messages. Pure functions
// over text, so every one can be tested without a git repo.
import { validId } from './sow-lint.mjs';

const check = (label, ok, detail = '') => ({ label, ok: !!ok, detail });

const CORE_HEADING = /^## Sassy core (\d+\.\d+)\b.*$/m;

/** The core block of a README: from its heading to the next `## ` heading. */
export function coreBlock(src) {
  const m = CORE_HEADING.exec(src);
  if (!m) return null;
  const rest = src.slice(m.index);
  const next = rest.slice(1).search(/^## /m);
  const text = next < 0 ? rest : rest.slice(0, next + 1);
  return { version: m[1], lines: text.split('\n').map((l) => l.trimEnd()).filter(Boolean) };
}

const isRule = (line) => line.startsWith('- ');

/** R1 and R11. `template` is the released README template holding the exact core block. */
export function lintReadme(src, template) {
  src = src.replace(/\r\n?/g, '\n');
  const out = [];
  const headings = [];
  let fenced = false;
  for (const line of src.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    else if (!fenced && line.startsWith('## ')) headings.push(line.slice(3).trim());
  }
  const wanted = [['Purpose', /^purpose$/i], ['Sassy core', /^sassy core \d/i], ['Local rules', /^local rules$/i], ['How it works', /^how it works$/i]];
  const at = wanted.map(([, re]) => headings.findIndex((h) => re.test(h)));
  const missing = wanted.filter((_, i) => at[i] < 0).map(([n]) => n);
  out.push(check('README has Purpose, Sassy core, Local rules and How it works', !missing.length, missing.length ? `missing ${missing.join(', ')}` : ''));
  if (!missing.length) out.push(check('README sections are in order', at.every((n, i) => i === 0 || n > at[i - 1])));

  const mine = coreBlock(src);
  const released = coreBlock(template);
  if (mine && mine.version !== released.version) {
    out.push(check('Core block matches its release', false,
      `README is on ${mine.version}, this Sassy checks ${released.version}: upgrade the block, or pin the tag you use`));
  } else if (mine) {
    const extra = mine.lines.filter((l) => !released.lines.includes(l));
    const lost = released.lines.filter((l) => !isRule(l) && !mine.lines.includes(l));
    const order = mine.lines.filter((l) => released.lines.includes(l)).map((l) => released.lines.indexOf(l));
    const sorted = order.every((n, i) => i === 0 || n > order[i - 1]);
    const bad = extra[0] ? `not in the release: ${extra[0].slice(0, 60)}` : lost[0] ? `lost: ${lost[0].slice(0, 60)}` : sorted ? '' : 'rules are reordered or repeated';
    out.push(check(`Core block matches the ${released.version} release`, !bad, bad));
  }
  const local = src.split(/^## /m).find((s) => /^local rules\s*$/im.test(s.split('\n')[0]));
  if (local) out.push(check('Local rules name the owner', /\bowner\b/i.test(local)));
  return out;
}

const PATH_RE = /^(?:\.\/)?[\w@.-]+(?:\/[\w@.*-]+)+\/?$/;

/**
 * Paths the README names that the tree no longer has. Only a path under a
 * tracked top-level folder counts, so another repo's paths and URLs don't.
 */
export function deadPaths(src, tracked, isIgnored = () => false) {
  const tops = new Set(tracked.filter((f) => f.includes('/')).map((f) => f.split('/')[0]));
  const found = new Set();
  let fenced = false;
  for (const line of src.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced) found.add(line.trim().split(/\s+/)[0]);
    else for (const m of line.matchAll(/`([^`\s]+)`/g)) found.add(m[1]);
  }
  return [...found].filter((raw) => {
    const p = raw.replace(/^\.\//, '').replace(/\/$/, '');
    const top = p.split('/')[0];
    // wip/ empties and refills, so naming a file or the folder there isn't drift.
    if (!PATH_RE.test(raw) || !tops.has(top) || top === 'wip') return false;
    const re = new RegExp(`^${p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}(/|$)`);
    return !tracked.some((f) => re.test(f)) && !isIgnored(p);
  });
}

// The marker must start the line or follow a space, so a URL's // isn't one,
// and -- needs a space or [ after it, so a command's --flag isn't either.
const COMMENT = /(?:^|\s)(?:\/\/|\/\*|\*|#|--(?=[\s[])|<!--)(.*)$/;
const BANNED = [
  [/\b(?:TODO|FIXME|XXX)\b(?=\s*[:(]|\s+[a-z]|\s*$)/, 'do it now or write a SOW'],
  [/\[SOW \d{8}-/, 'SOW refs live in commit titles'],
  [/\bwip\/\d{8}-[a-z0-9-]+/, 'SOW refs live in commit titles'],
];

/** Comments the core block bans: TODOs and SOW refs. */
export function lintComments(src) {
  const out = [];
  src.split('\n').forEach((line, i) => {
    const m = COMMENT.exec(line);
    if (!m) return;
    const hit = BANNED.find(([re]) => re.test(m[1]));
    if (hit) out.push({ line: i + 1, text: line.trim().slice(0, 80), why: hit[1] });
  });
  return out;
}

/** CLAUDE.md and AGENTS.md: one short instruction to read the README. */
export function isPointer(src) {
  return /\bread\b.*\bREADME\b/i.test(src) && src.trim().split(/\s+/).length <= 25;
}

/**
 * R2, R6 and R7 for one commit. `changed` and `deleted` are paths, and
 * `resolves(id)` says whether that SOW is in wip/ at the commit or its parent.
 */
export function lintMessage(message, { changed, deleted, resolves }) {
  const title = message.split('\n')[0];
  const problems = [];
  const id = /^\[SOW ([^\]]+)\]/.exec(title)?.[1];
  if (id) {
    if (!validId(id)) problems.push(`"${id}" is not a YYYYMMDD-slug ID`);
    if (!/^\[SOW [^\]]+\]  \S/.test(title) && !/^\[SOW [^\]]+\] \[SOW /.test(title)) problems.push('title needs exactly two spaces after [SOW <id>]');
    if (!resolves(id)) problems.push(`wip/${id}.md is not in wip/ at this commit`);
  } else if (changed.includes('README.md')) {
    problems.push('changes README.md without a [SOW <id>] title');
  }
  for (const f of deleted.filter((f) => /^wip\/[^/]+\.md$/.test(f))) {
    const gone = f.slice(4, -3);
    if (!title.includes(`[SOW ${gone}]`)) problems.push(`deletes ${f} without [SOW ${gone}] in the title`);
    if (!/\b(clos(e|es|ed|ing)|done|met|complete[ds]?|landed)\b|\babandoned: *\S/i.test(message)) {
      problems.push(`deletes ${f} without saying it is done, or "Abandoned: <reason>"`);
    }
  }
  return problems;
}
