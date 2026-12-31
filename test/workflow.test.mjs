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
