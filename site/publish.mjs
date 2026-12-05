// Publishes dist/ to the gh-pages branch as a normal commit on top of the
// branch's history, so no force-push is ever needed.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (args, cwd = root) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

execFileSync('node', [join(root, 'site/build.mjs')], { stdio: 'inherit' });
const head = git(['rev-parse', '--short', 'HEAD']);
const wt = mkdtempSync(join(tmpdir(), 'sassy-pages-'));
let hasBranch = true;
try { git(['fetch', 'origin', 'gh-pages']); } catch { hasBranch = false; }
if (hasBranch) git(['worktree', 'add', '--detach', wt, 'FETCH_HEAD']);
else { git(['worktree', 'add', '--detach', wt]); git(['checkout', '--orphan', 'gh-pages-tmp'], wt); }
try {
  for (const f of readdirSync(wt)) if (f !== '.git') rmSync(join(wt, f), { recursive: true, force: true });
  cpSync(join(root, 'dist'), wt, { recursive: true });
  git(['add', '-A'], wt);
  if (git(['status', '--porcelain'], wt)) {
    git(['commit', '-q', '-m', `Publish site from ${head}`], wt);
    git(['push', 'origin', 'HEAD:refs/heads/gh-pages'], wt);
    console.log(`published ${head} to gh-pages`);
  } else console.log('gh-pages already up to date');
} finally {
  git(['worktree', 'remove', '--force', wt]);
  try { git(['branch', '-D', 'gh-pages-tmp']); } catch {}
}
