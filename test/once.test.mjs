import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/sassy.mjs', import.meta.url));

test('through a pull request, a change is read when it is ready and again only when it changed', async (t) => {
  let asked = 0;
  const server = createServer((req, res) => {
    asked++;
    req.resume().on('end', () => res.end(JSON.stringify({ choices: [{ message: { content: '{"findings": []}' } }] })));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const dir = mkdtempSync(join(tmpdir(), 'sassy-once-'));
  t.after(() => { server.close(); rmSync(dir, { recursive: true }); });
  const git = (...a) => execFileSync('git', ['-c', 'user.name=Ada', '-c', 'user.email=ada@example.com', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
  const commit = (name, text) => { writeFileSync(join(dir, name), text); git('add', '-A'); git('commit', '-qm', `Change ${name}`); };
  const last = join(dir, '.git', 'last.md');
  // What CI would do: ask, then keep the comment.
  const push = async (action) => {
    const before = asked;
    const args = [bin, 'review', '--base', 'main', '--model', 'm', '--url', `http://127.0.0.1:${server.address().port}`, '--once', action, '--last', last];
    const [code, text] = await new Promise((done) => execFile('node', args, { cwd: dir, encoding: 'utf8' }, (e, out) => done([e?.code ?? 0, out])));
    writeFileSync(last, text);
    const head = git('rev-parse', '--short=7', 'HEAD');
    const passes = code === 0 && text.includes('no problems found') && text.includes(`<sub>${head}, read by m`);
    assert.ok(passes || (code === 1 && text.includes(`${head} hasn't been read`)), text);
    return { passes, read: asked - before };
  };
  const READ = { passes: true, read: 1 }, SAME = { passes: true, read: 0 }, UNREAD = { passes: false, read: 0 };

  git('init', '-qb', 'main');
  commit('README.md', '# A\n');
  commit('b.js', 'b();\n'.repeat(40));
  git('checkout', '-qb', 'work');
  commit('b.js', `${'b();\n'.repeat(39)}c();\n`);
  assert.deepEqual(await push('ready_for_review'), READ);
  assert.deepEqual(await push('reopened'), SAME);

  git('checkout', '-q', 'main');
  commit('other.js', 'o();\n');
  git('checkout', '-q', 'work');
  git('merge', '-q', '--no-edit', 'main');
  assert.deepEqual(await push('synchronize'), SAME, 'a merge that touched none of its files');

  git('checkout', '-q', 'main');
  commit('b.js', `a();\n${'b();\n'.repeat(39)}`);
  git('checkout', '-q', 'work');
  git('merge', '-q', '--no-edit', 'main');
  assert.deepEqual(await push('synchronize'), UNREAD, 'a merge that changed one of its files');
  assert.deepEqual(await push('ready_for_review'), READ);

  commit('d.js', 'd();\n');
  assert.deepEqual(await push('synchronize'), UNREAD);
  git('reset', '-q', '--hard', 'HEAD^');
  assert.deepEqual(await push('synchronize'), UNREAD, 'the comment is about the push before, so it is read again');
  assert.deepEqual(await push('ready_for_review'), READ);
  git('commit', '-q', '--allow-empty', '-m', 'Loosen a rule');
  assert.deepEqual(await push('synchronize'), UNREAD, 'words are read too');
});
