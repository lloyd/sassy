import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sassy = fileURLToPath(new URL('../bin/sassy.mjs', import.meta.url));

test('commits are checked in a clone without old file contents, as CI has it', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'sassy-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_NO_LAZY_FETCH: '1', NO_COLOR: '1',
    GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b' };
  const from = join(dir, 'from'), clone = join(dir, 'clone');
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (title, sow) => {
    writeFileSync(join(from, 'wip/20260101-thing.md'), sow);
    git(from, 'add', '-A');
    git(from, 'commit', '-q', '-m', title);
    return git(from, 'rev-parse', 'HEAD');
  };
  mkdirSync(join(from, 'wip'), { recursive: true });
  git(from, 'init', '-q');
  git(from, 'config', 'uploadpack.allowFilter', 'true');
  const base = commit('Start', 'one');
  commit('[SOW 20260101-thing] Change the plan', 'two');
  commit('[SOW 20260101-thing] Change it again', 'three');
  commit('[SOW 20260102-other] Cite a plan that is not there', 'four');
  git(dir, 'clone', '-q', '--filter=blob:none', `file://${from}`, clone, '--no-checkout');

  const r = spawnSync('node', [sassy, 'commits', `${base}..HEAD`], { cwd: clone, env, encoding: 'utf8' });
  const marks = r.stdout.split('\n').filter((l) => /^[✓✗]/.test(l)).map((l) => l[0]);
  assert.deepEqual(marks, ['✓', '✓', '✗'], r.stdout + r.stderr);
});
