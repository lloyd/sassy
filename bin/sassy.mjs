#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { lintSow, validId } from '../lib/sow-lint.mjs';

const USAGE = `sassy: checks for the Simple Anti-drift Spec SYstem

  sassy lint [files...]          SOW shape and word limits (R9, R10). Default: wip/*.md
  sassy commits <range>          [SOW <id>] titles present, well-formed and resolving (R2, R6)
  sassy docs [--allow <path>]... no hand-written prose outside README.md and wip/
  sassy stale [--days 30]        SOWs that have sat in wip/ too long
  sassy check [--base <ref>]     lint + docs + stale, plus commits since <ref>

Exit status is non-zero if any check fails.`;

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = c(31), green = c(32), dim = c(2), bold = c(1);

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function wipFiles() {
  if (!existsSync('wip')) return [];
  return readdirSync('wip').filter((f) => f.endsWith('.md')).sort().map((f) => join('wip', f));
}

function lint(files) {
  if (!files.length) files = wipFiles();
  if (!files.length) {
    console.log(dim('wip/ is empty: nothing in flight.'));
    return true;
  }
  let ok = true;
  for (const file of files) {
    const r = lintSow(readFileSync(file, 'utf8'), { filename: /(^|\/)wip\//.test(file) ? file : undefined });
    ok &&= r.ok;
    console.log(`${r.ok ? green('✓') : red('✗')} ${bold(file)}  ${dim(`TL;DR ${r.stats.tldrWords}w ~${r.stats.tldrSeconds}s · SOW ${r.stats.sowWords}w`)}`);
    for (const ch of r.checks) {
      if (!ch.ok || process.argv.includes('-v')) {
        console.log(`    ${ch.ok ? green('✓') : red('✗')} ${ch.label}${ch.detail ? dim(`  (${ch.detail})`) : ''}`);
      }
    }
  }
  return ok;
}

const TITLE_RE = /^\[SOW ([^\]]+)\]/;

function commits(range) {
  if (!range) throw new Error('commits needs a range, e.g. origin/main..HEAD');
  const shas = git('rev-list', '--reverse', range).split('\n').filter(Boolean);
  let ok = true;
  for (const sha of shas) {
    const title = git('log', '-1', '--format=%s', sha);
    const changed = git('diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha).split('\n');
    const problems = [];
    const m = TITLE_RE.exec(title);
    if (m) {
      const id = m[1];
      if (!validId(id)) problems.push(`"${id}" is not a YYYYMMDD-slug ID`);
      if (!/^\[SOW [^\]]+\]  \S/.test(title)) problems.push('title needs exactly two spaces after [SOW <id>]');
      const path = `wip/${id}.md`;
      const at = (ref) => { try { git('cat-file', '-e', `${ref}:${path}`); return true; } catch { return false; } };
      // A closing commit deletes the SOW, so it resolves against the parent too.
      if (!at(sha) && !at(`${sha}^`)) problems.push(`${path} is not in wip/ at this commit`);
    } else if (changed.includes('README.md')) {
      problems.push('changes README.md without a [SOW <id>] title');
    }
    ok &&= problems.length === 0;
    console.log(`${problems.length ? red('✗') : green('✓')} ${dim(sha.slice(0, 7))} ${title}`);
    for (const p of problems) console.log(`    ${red(p)}`);
  }
  return ok;
}

const PROSE = /\.(md|markdown|mdx|txt|rst|adoc|org)$/i;
const ALWAYS = ['README.md', 'CLAUDE.md', 'AGENTS.md'];

function docs(allow) {
  const tracked = git('ls-files').split('\n').filter(Boolean);
  const stray = tracked.filter((f) =>
    PROSE.test(f) &&
    !/^(LICENSE|COPYING|NOTICE)/i.test(f.split('/').pop()) &&
    !ALWAYS.includes(f) &&
    !/^wip\/[^/]+\.md$/.test(f) &&
    !allow.some((a) => f === a || f.startsWith(a.endsWith('/') ? a : a + '/')));
  for (const f of ['CLAUDE.md', 'AGENTS.md']) {
    if (tracked.includes(f) && readFileSync(f, 'utf8').length > 400) stray.push(`${f} (should only say: read the README)`);
  }
  if (!stray.length) console.log(`${green('✓')} no stray docs`);
  for (const f of stray) console.log(`${red('✗')} stray prose: ${f}`);
  return stray.length === 0;
}

function stale(days) {
  let ok = true;
  for (const f of wipFiles()) {
    const added = git('log', '--diff-filter=A', '--format=%ct', '-1', '--', f);
    if (!added) continue;
    const age = Math.floor((Date.now() / 1000 - Number(added)) / 86400);
    const bad = age > days;
    ok &&= !bad;
    console.log(`${bad ? red('✗') : green('✓')} ${f} ${dim(`${age} day${age === 1 ? '' : 's'} in wip/`)}${bad ? red('  finish it, cut it, or abandon it') : ''}`);
  }
  return ok;
}

function opt(args, name, fallback) {
  const out = [];
  for (let i = 0; i < args.length; i++) if (args[i] === name) out.push(args[++i]);
  return out.length ? out : fallback;
}

const [cmd, ...args] = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('-'));
let ok;
try {
  switch (cmd) {
    case 'lint': ok = lint(files); break;
    case 'commits': ok = commits(files[0]); break;
    case 'docs': ok = docs(opt(args, '--allow', [])); break;
    case 'stale': ok = stale(Number(opt(args, '--days', [30])[0])); break;
    case 'check': {
      const base = opt(args, '--base', [null])[0];
      ok = lint([]);
      ok = docs(opt(args, '--allow', [])) && ok;
      ok = stale(Number(opt(args, '--days', [30])[0])) && ok;
      if (base) ok = commits(`${base}..HEAD`) && ok;
      break;
    }
    default:
      console.log(USAGE);
      ok = cmd === undefined || cmd === 'help' || cmd === '--help';
  }
} catch (e) {
  console.error(red(e.message));
  ok = false;
}
process.exit(ok ? 0 : 1);
