#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintSow } from '../lib/sow-lint.mjs';
import { ask, material, needsCare, onceRead, onGoogleCloud, remember, render, review as read } from '../lib/review.mjs';
import { deadPaths, isPointer, lintComments, lintMessage, lintReadme } from '../lib/tree-lint.mjs';

const USAGE = `sassy: checks for the Simple Anti-drift Spec SYstem

  sassy lint [files...]          SOW shape and word limits (R9, R10). Default: wip/*.md
  sassy readme                   README sections, core block, owner and the paths it names (R1, R11)
  sassy comments [--allow <p>]   no TODOs or SOW refs in comments
  sassy commits <range>          [SOW <id>] titles, and why a SOW was deleted (R2, R6, R7)
  sassy message <file>           the same, for the commit being made
  sassy docs [--allow <path>]... no hand-written prose outside README.md and wip/
  sassy stale [--days 30]        SOWs that have sat in wip/ too long
  sassy check [--base <ref>]     all of the above but message, plus commits since <ref>
                                 (--no-stale leaves stale out)
  sassy hook [--run <cmd>]...    install git hooks: check and message on every commit, then each
                                 <cmd>. Takes check's --allow too.
  sassy review --base <ref>      ask a model what the checks above can't judge. Needs --model, and
                                 the key in SASSY_LLM_KEY. --url and --api (anthropic or openai)
                                 reach a gateway or local server; --google-cloud <provider> needs
                                 no key in GitHub Actions; --blocks fails on findings.
                                 --first-model <cheaper one> reads first and hands up to --model
                                 what it isn't sure of; --careful <path>, where * is anything,
                                 always goes to --model. --once <what GitHub says happened> with
                                 --last <file, the comment there is now> asks no model about files
                                 already read, or about a push to a pull request that was ready
  sassy prompt --base <ref>      print that review's whole prompt, to pipe to any model

Exit status is non-zero if any check fails.`;

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = c(31), green = c(32), dim = c(2), bold = c(1);

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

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

const root = fileURLToPath(new URL('..', import.meta.url));

function readme() {
  const src = existsSync('README.md') ? readFileSync('README.md', 'utf8') : '';
  const checks = lintReadme(src, readFileSync(join(root, 'templates/README.md'), 'utf8'));
  const ignored = (p) => { try { git('check-ignore', '-q', p); return true; } catch { return false; } };
  const dead = deadPaths(src, tracked(), ignored);
  checks.push({ label: 'Every path the README names exists', ok: !dead.length, detail: dead.join(', ') });
  for (const ch of checks) {
    if (!ch.ok) console.log(`${red('✗')} ${ch.label}${ch.detail ? dim(`  (${ch.detail})`) : ''}`);
  }
  const ok = checks.every((ch) => ch.ok);
  if (ok) console.log(`${green('✓')} README shape and core block`);
  return ok;
}

function comments(allow) {
  let ok = true;
  for (const f of tracked()) {
    if (PROSE.test(f) || allowed(f, allow) || !existsSync(f)) continue;
    const src = readFileSync(f, 'utf8');
    if (src.includes('\0')) continue;
    for (const p of lintComments(src)) {
      ok = false;
      console.log(`${red('✗')} ${f}:${p.line} ${p.text} ${dim(`(${p.why})`)}`);
    }
  }
  if (ok) console.log(`${green('✓')} no TODOs or SOW refs in comments`);
  return ok;
}

// Not cat-file, which wants the file itself: CI's checkout has the history without old contents.
const has = (ref) => { try { git('rev-parse', '--verify', '--quiet', ref); return true; } catch { return false; } };
const lines = (s) => s.split('\n').filter(Boolean);

function commits(range) {
  if (!range) throw new Error('commits needs a range, e.g. origin/main..HEAD');
  let ok = true;
  for (const sha of lines(git('rev-list', '--reverse', '--no-merges', range))) {
    const message = git('log', '-1', '--format=%B', sha);
    const diff = (...a) => lines(git('diff-tree', '--no-commit-id', '--name-only', '--no-renames', '-r', '--root', ...a, sha));
    const problems = lintMessage(message, {
      changed: diff(),
      deleted: diff('--diff-filter=D'),
      // A closing commit deletes the SOW, so it resolves against the parent too.
      resolves: (id) => has(`${sha}:wip/${id}.md`) || has(`${sha}^:wip/${id}.md`),
    });
    ok &&= problems.length === 0;
    console.log(`${problems.length ? red('✗') : green('✓')} ${dim(sha.slice(0, 7))} ${message.split('\n')[0]}`);
    for (const p of problems) console.log(`    ${red(p)}`);
  }
  return ok;
}

function message(file) {
  if (!file) throw new Error('message needs the file git passes to commit-msg');
  const text = readFileSync(file, 'utf8').split('\n').filter((l) => !l.startsWith('#')).join('\n').trimStart();
  // A merge has no work of its own, and a fixup's title goes when it is squashed.
  if (has('MERGE_HEAD') || /^(fixup|squash|amend)! /.test(text)) return true;
  const base = has('HEAD') ? 'HEAD' : git('hash-object', '-t', 'tree', '/dev/null');
  const diff = (...a) => lines(git('diff', '--cached', '--name-only', '--no-renames', ...a, base));
  const problems = lintMessage(text, {
    changed: diff(),
    deleted: diff('--diff-filter=D'),
    resolves: (id) => has(`:wip/${id}.md`) || has(`HEAD:wip/${id}.md`),
  });
  for (const p of problems) console.log(`${red('✗')} ${p}`);
  return problems.length === 0;
}

function reviewInput(base) {
  if (!base) throw new Error('needs --base <ref>, e.g. --base origin/main');
  const from = git('merge-base', base, 'HEAD');
  const range = `${from}..HEAD`;
  // Everything is read from git, never the disk: a change could add a symlink to a file outside the repo.
  const show = (ref) => { try { return git('show', ref); } catch { return null; } };
  const messages = git('log', '--reverse', '--no-merges', '--format=%B%n--', range);
  const touched = lines(git('diff', '--name-only', '--no-renames', range, '--', 'wip/'));
  const named = [...messages.matchAll(/\[SOW ([\w-]+)\]/g)].map((m) => `wip/${m[1]}.md`);
  const sows = [...new Set([...named, ...touched])].filter((p) => p.endsWith('.md')).map((path) => {
    const now = show(`HEAD:${path}`);
    // A SOW added and deleted in one branch is in neither end, so take its last version.
    const last = now === null ? git('log', '-1', '--diff-filter=AM', '--format=%H', 'HEAD', '--', path) : '';
    return { path, deleted: now === null, text: now ?? (last && show(`${last}:${path}`)) };
  }).filter((s) => s.text);
  // A deleted file is named, without the lines that went with it.
  const paths = lines(git('diff', '--name-only', '--no-renames', range));
  const was = show(`${from}:README.md`) ?? '';
  const is = show('HEAD:README.md') ?? '';
  const diff = git('diff', '-U12', '--no-renames', '--irreversible-delete', '--no-ext-diff', '--no-textconv', range, '--', '.', ':!wip/', ':!*.lock', ':!*lock.json');
  // Every file the change touches, as it leaves them, and what its commits say. A merge adds nothing to either.
  const files = git('diff', '--raw', '--abbrev=40', '--no-renames', range).replace(/^:\d+ (\d+) \w+ (\w+) \w+/gm, '$1 $2');
  const print = createHash('sha256').update(`${files}\n\n${messages}`).digest('hex');
  return { user: material({ readme: is, sows, messages, diff }), paths, was, is, print };
}

const instructions = () => readFileSync(join(root, 'prompts/review.md'), 'utf8');
const firstInstructions = () => `${instructions()}\n${readFileSync(join(root, 'prompts/first.md'), 'utf8')}`;

async function review(args) {
  const one = (name) => opt(args, name, [''])[0];
  const model = one('--model');
  if (!model) throw new Error('review needs --model');
  const input = reviewInput(one('--base'));
  const commit = git('rev-parse', '--short=7', 'HEAD').slice(0, 7);
  const action = one('--once');
  if (action) {
    const last = one('--last');
    const said = onceRead({ comment: last && existsSync(last) ? readFileSync(last, 'utf8') : '', print: input.print, commit, action });
    if (said) {
      console.log(said.text);
      return said.ok;
    }
  }
  const cloud = one('--google-cloud');
  const say = async (name, system) => {
    const to = cloud ? await onGoogleCloud(cloud, name) : { model: name, key: process.env.SASSY_LLM_KEY, url: one('--url'), api: one('--api') };
    return ask({ ...to, system, user: input.user });
  };
  const first = one('--first-model');
  const why = first ? needsCare({ ...input, careful: opt(args, '--careful', []) }) : '';
  const result = await read({ model, first, why, system: instructions(), firstSystem: firstInstructions(), user: input.user, say });
  const blocks = args.includes('--blocks');
  const ok = !blocks || result.kept.length === 0;
  const comment = render(result, { ...result, blocks, commit });
  console.log(action ? remember(comment, input.print, ok) : comment);
  return ok;
}

const MARK = '# Installed by sassy hook';
const sh = (s) => `'${s.replace(/'/g, "'\\''")}'`;

function hook(allow, runs) {
  let path = '';
  try { path = git('config', 'core.hooksPath'); } catch { /* unset */ }
  if (path) throw new Error(`core.hooksPath is ${path}: call sassy check and sassy message from the hooks there`);
  const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
  const hooks = join(common, 'hooks');
  const files = ['pre-commit', 'commit-msg'].map((n) => join(hooks, n));
  for (const f of files) {
    if (existsSync(f) && !readFileSync(f, 'utf8').includes(MARK)) throw new Error(`${f} is someone else's hook: move it first`);
  }
  // A copy, so a commit needs no network and runs the version that was installed.
  const home = join(common, 'sassy');
  rmSync(home, { recursive: true, force: true });
  mkdirSync(hooks, { recursive: true });
  for (const p of ['bin', 'lib', 'prompts', 'templates', 'package.json']) cpSync(join(root, p), join(home, p), { recursive: true });
  const bin = sh(join(home, 'bin/sassy.mjs'));
  const flags = allow.map((a) => ` --allow ${sh(a)}`).join('');
  // The commit is what's staged, so the checks read a checkout of the index.
  writeFileSync(files[0], `#!/bin/sh
${MARK}; run it again to update.
dir=$(git rev-parse --absolute-git-dir) || exit 1
index=$(git rev-parse --path-format=absolute --git-path index) || exit 1
tmp=$(mktemp -d) || exit 1
trap 'rm -rf "$tmp"' EXIT
git checkout-index -a --prefix="$tmp/" || exit 1
(cd "$tmp" && GIT_DIR="$dir" GIT_WORK_TREE="$tmp" GIT_INDEX_FILE="$index" node ${bin} check --no-stale${flags}) || exit 1
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE
${runs.map((r) => `sh -c ${sh(r)} || { echo ${sh(`sassy hook: failed: ${r}`)} >&2; exit 1; }\n`).join('')}`);
  writeFileSync(files[1], `#!/bin/sh
${MARK}; run it again to update.
exec node ${bin} message "$1"
`);
  for (const f of files) chmodSync(f, 0o755);
  console.log(`${green('✓')} installed pre-commit and commit-msg in ${hooks}`);
  return true;
}

const PROSE = /\.(md|markdown|mdx|txt|rst|adoc|org)$/i;
const ALWAYS = ['README.md', 'CLAUDE.md', 'AGENTS.md'];

const tracked = () => git('ls-files').split('\n').filter(Boolean);
const allowed = (f, allow) => allow.some((a) => f === a || f.startsWith(a.endsWith('/') ? a : a + '/'));

function docs(allow) {
  const files = tracked();
  const stray = files.filter((f) =>
    PROSE.test(f) &&
    !/^(LICENSE|COPYING|NOTICE)/i.test(f.split('/').pop()) &&
    !ALWAYS.includes(f) &&
    !/^wip\/[^/]+\.md$/.test(f) &&
    !allowed(f, allow));
  for (const f of ['CLAUDE.md', 'AGENTS.md']) {
    if (files.includes(f) && !isPointer(readFileSync(f, 'utf8'))) stray.push(`${f} (should only say: read the README)`);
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
    case 'readme': ok = readme(); break;
    case 'comments': ok = comments(opt(args, '--allow', [])); break;
    case 'commits': ok = commits(files[0]); break;
    case 'message': ok = message(files[0]); break;
    case 'review': ok = await review(args); break;
    case 'prompt': console.log(`${instructions()}\n${reviewInput(opt(args, '--base', [''])[0]).user}`); ok = true; break;
    case 'hook': ok = hook(opt(args, '--allow', []), opt(args, '--run', [])); break;
    case 'docs': ok = docs(opt(args, '--allow', [])); break;
    case 'stale': ok = stale(Number(opt(args, '--days', [30])[0])); break;
    case 'check': {
      const base = opt(args, '--base', [null])[0];
      const allow = opt(args, '--allow', []);
      ok = lint([]);
      ok = readme() && ok;
      ok = docs(allow) && ok;
      ok = comments(allow) && ok;
      if (!args.includes('--no-stale')) ok = stale(Number(opt(args, '--days', [30])[0])) && ok;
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
// Not process.exit, which drops output still waiting on a pipe.
process.exitCode = ok ? 0 : 1;
