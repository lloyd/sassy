import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MARKER } from '../lib/review.mjs';

const workflow = readFileSync(new URL('../.github/workflows/sassy.yml', import.meta.url), 'utf8');
// The shell of the step that asks the model, without its indentation.
const script = /- id: ask\n[\s\S]*?\n {8}run: \|\n((?: {10}.*\n|\n)+)/.exec(workflow)[1].replace(/^ {10}/gm, '');

// Runs that shell with a stand-in for the review, and says what CI would see.
function ask(t, review, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sassy-'));
  t.after(() => rmSync(dir, { recursive: true }));
  mkdirSync(join(dir, 'project'));
  mkdirSync(join(dir, 'sassy/bin'), { recursive: true });
  writeFileSync(join(dir, 'sassy/bin/sassy.mjs'), review);
  const files = { GITHUB_STEP_SUMMARY: join(dir, 'summary'), GITHUB_OUTPUT: join(dir, 'output') };
  const r = spawnSync('bash', ['-e', '-c', script], { cwd: join(dir, 'project'), encoding: 'utf8',
    env: { ...process.env, ...files, RUNNER_TEMP: dir, BASE: 'b', HEAD: '1234567890', MODEL: 'm', URL: '', API: '', CLOUD: '', BLOCKS: 'false', ...env } });
  assert.equal(r.status, 0, r.stderr);
  return { failed: readFileSync(files.GITHUB_OUTPUT, 'utf8') !== 'status=0\n', comment: readFileSync(join(dir, 'review.md'), 'utf8') };
}

test('a review that could not run fails, and its comment says so', (t) => {
  const r = ask(t, 'console.error("tokens\\nthe model API answered 402: <b>No @credit</b>"); process.exitCode = 1;');
  assert.ok(r.failed);
  assert.ok(r.comment.startsWith(MARKER));
  assert.match(r.comment, /did not run on 1234567, .*: the model API answered 402: bNo credit\/b\n$/);
});

test('a review that ran is passed on as it is, and fails only when asked to', (t) => {
  assert.deepEqual(ask(t, 'console.log("2 things")'), { failed: false, comment: '2 things\n' });
  assert.deepEqual(ask(t, 'console.log("2 things"); process.exitCode = 1;', { BLOCKS: 'true' }), { failed: true, comment: '2 things\n' });
});

test('a first model and careful paths reach the review as they were written', (t) => {
  const say = 'console.log(process.argv.slice(2).join("|"))';
  assert.match(ask(t, say, { FIRST: 'small', CAREFUL: 'server/ */migrations/' }).comment, /\|--first-model\|small\|--careful\|server\/\|--careful\|\*\/migrations\/\n$/);
  assert.doesNotMatch(ask(t, say).comment, /first-model|careful/);
});

test('with review-once, an unread push fails with a comment that says what to do', (t) => {
  const sassy = new URL('..', import.meta.url).pathname;
  const run = `import { spawnSync } from 'node:child_process';
    const r = spawnSync('node', [${JSON.stringify(join(sassy, 'bin/sassy.mjs'))}, ...process.argv.slice(2)], { encoding: 'utf8', env: { ...process.env, SASSY_LLM_KEY: 'x' } });
    process.stdout.write(r.stdout); process.stderr.write(r.stderr); process.exitCode = r.status;`;
  const repo = mkdtempSync(join(tmpdir(), 'sassy-once-'));
  t.after(() => rmSync(repo, { recursive: true }));
  const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=A', '-c', 'user.email=a@b.c', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: repo, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const write = (name, text) => { writeFileSync(join(repo, name), text); git('add', '-A'); git('commit', '-qm', `Change ${name}`); };
  git('init', '-qb', 'main');
  write('README.md', '# A\n');
  git('checkout', '-qb', 'work');
  write('a.js', 'one();\n');
  const read = (action, last = '') => ask(t, run, { ONCE: action, BASE: 'main', GIT_DIR: join(repo, '.git'), URL: 'http://127.0.0.1:1', LAST: last });
  const unread = read('synchronize');
  assert.ok(unread.failed);
  assert.match(unread.comment, new RegExp(`${git('rev-parse', '--short=7', 'HEAD')} hasn't been read`));
  // Marked ready, it goes to the model, and nothing answers there.
  assert.match(read('ready_for_review').comment, /did not run on/);
});
