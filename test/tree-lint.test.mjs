import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deadPaths, isPointer, lintComments, lintMessage, lintReadme } from '../lib/tree-lint.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const template = read('templates/README.md');
const sow = read('templates/sow.md');
const failing = (src) => lintReadme(src, template).filter((c) => !c.ok).map((c) => c.label);
const good = template.replace(/## Local rules[\s\S]*?(?=## How it works)/, '## Local rules\n\n1. **Owner:** Ada.\n\n');

test('a README on the released core passes, with whole rules deleted too', () => {
  assert.deepEqual(failing(good), []);
  assert.deepEqual(failing(good.replace(/- \*\*No documentation\.\*\*.*\n/, '')), []);
});

test('the core block in the spec is the one in the template', () => {
  for (const line of /## Sassy core[\s\S]*?(?=\n## )/.exec(template)[0].split('\n')) assert.ok(read('spec/sassy.md').includes(line), line);
});

test('a reworded, reordered, added or outdated core rule fails', () => {
  assert.equal(failing(good.replace('100 words at most', '200 words at most')).length, 1);
  assert.equal(failing(good.replace(/(- \*\*This README.*\n)(- \*\*One SOW.*\n)/, '$2$1')).length, 1);
  assert.equal(failing(good.replace(/(- \*\*This README.*\n)/, '$1- **Move fast.**\n')).length, 1);
  assert.equal(failing(good.replace(/^\*\[Sassy\].*\n/m, '')).length, 1);
  assert.equal(failing(good.replace('## Sassy core 0.3', '## Sassy core 0.1')).length, 1);
});

test('missing sections and a missing owner fail', () => {
  assert.equal(failing(good.replace('## Purpose', '## Why')).length, 1);
  assert.equal(failing(good.replace('**Owner:** Ada.', 'Be nice.')).length, 1);
  assert.ok(failing('# x\n').length);
});

test('paths the README names must exist, when they are under a tracked folder', () => {
  const tree = ['README.md', 'src/a.rs', 'src/deep/b.rs', 'wip/20260101-x.md'];
  const dead = (s, ign) => deadPaths(s, tree, ign);
  assert.deepEqual(dead('`src/a.rs` `src/deep` `src/deep/` `src/*.rs` `src/*/b.rs`'), []);
  assert.deepEqual(dead('`src/gone.rs` and `src/*.lua`'), ['src/gone.rs', 'src/*.lua']);
  assert.deepEqual(dead('```\nsrc/a.rs  the a\nsrc/old.rs  the old\n```'), ['src/old.rs']);
  assert.deepEqual(dead('`other/x.rs` `https://a.b/src/x` `and/or` `wip/20250101-old.md` `src/<name>.rs`'), []);
  assert.deepEqual(dead('`src/out.js`', (p) => p === 'src/out.js'), []);
});

test('TODOs and SOW refs are caught in comments only', () => {
  const lines = (s) => lintComments(s).map((p) => p.line);
  // Split up, so this file passes the check it tests.
  const [todo, sow] = ['TO' + 'DO', '[SO' + 'W 20260101-x]'];
  assert.deepEqual(lines(`// ${todo}: later\nlet x; // FIX${'ME'}\n# ${todo}(ada) y\n-- see ${'wip'}/20260101-x\n/* ${sow} */`), [1, 2, 3, 4, 5]);
  assert.deepEqual(lines('let s = "TODO: x";\nout = "ABCXXX"\nfoo --grep "[SOW 20260101-x]"\nlet u = "http://a/TODO"\n// lists each TODO\'s owner'), []);
});

test('pointer files only point', () => {
  assert.ok(isPointer(read('CLAUDE.md')));
  assert.ok(isPointer('Read README.md.\n'));
  assert.ok(!isPointer('Use tabs.'));
  assert.ok(!isPointer(`Read README.md. ${'Also do this. '.repeat(10)}`));
});

test('commit messages', () => {
  const id = '20260101-x';
  const n = (msg, o = {}) => lintMessage(msg, { changed: [], deleted: [], resolves: (i) => i === id, ...o }).length;
  assert.equal(n('Fix a typo'), 0);
  for (const gap of ['', ' ', '  ', '   ']) assert.equal(n(`[SOW ${id}]${gap}Build it`), 0);
  assert.equal(n(`[SOW ${id}]  `), 1);
  assert.equal(n('[SOW 20260101-other]  Build it'), 1);
  assert.equal(n('Rewrite', { changed: ['README.md'] }), 1);
  const gone = { deleted: [`wip/${id}.md`] };
  assert.equal(n(`[SOW ${id}]  Close: criteria met`, gone), 0);
  assert.equal(n(`[SOW ${id}]  Drop it\n\nAbandoned: too slow`, gone), 0);
  assert.equal(n(`[SOW ${id}]  Drop it\n\nAbandoned:`, gone), 1);
  assert.equal(n('Tidy up', gone), 2);
});

test('the installed hooks judge what is staged', (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sassy it's "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  for (const k of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|PREFIX)$/.test(k)) delete env[k];
  const git = (...a) => execFileSync('git', a, { cwd: dir, env, encoding: 'utf8', stdio: 'pipe' });
  const put = (p, s) => writeFileSync(join(dir, p), s);
  const commit = (msg, ...a) => spawnSync('git', ['commit', '-m', msg, ...a], { cwd: dir, env, encoding: 'utf8' }).status === 0;
  git('init', '-q');
  git('config', 'user.name', 'Ada');
  git('config', 'user.email', 'ada@example.com');
  mkdirSync(join(dir, 'wip'));
  mkdirSync(join(dir, 'my notes'));
  put('README.md', good);
  put('wip/20260101-x.md', sow);
  put('my notes/a.txt', 'data');
  git('add', '-A');
  const install = (...a) => execFileSync('node', [fileURLToPath(new URL('../bin/sassy.mjs', import.meta.url)), 'hook', '--allow', 'my notes/', ...a], { cwd: dir, env, stdio: 'pipe' });
  install('--run', 'test ! -e unformatted');

  assert.ok(!commit('Start'), 'README without a SOW title');
  assert.ok(commit('[SOW 20260101-x]  Start'));

  put('a.js', `// ${'TODO'}: later\n`);
  git('add', '-A');
  put('a.js', 'ok();\n');
  assert.ok(!commit('Add a'), 'the staged TODO counts, though the file no longer has it');
  assert.ok(commit('Add a', '-a'), 'commit -a stages the fix');

  put('unformatted', '');
  assert.ok(!commit('Empty', '--allow-empty'), '--run fails');
  rmSync(join(dir, 'unformatted'));

  git('rm', '-q', 'wip/20260101-x.md');
  assert.ok(!commit('[SOW 20260101-x]  Remove'), 'no reason given');
  assert.ok(commit('[SOW 20260101-x]  Close: criteria met'));

  put('.git/hooks/pre-commit', '#!/bin/sh\n');
  assert.throws(() => install(), "someone else's hook stays");
});

test('the starter workflow pins this release', () => {
  const { version } = JSON.parse(read('package.json'));
  assert.ok(read('templates/ci.yml').includes(`sassy.yml@v${version}\n`));
});
