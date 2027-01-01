// Signs in the way a review does, then runs the two scores. The key is never printed.
import { spawnSync } from 'node:child_process';
import { ask, onGoogleCloud } from '../lib/review.mjs';

const [what, real, project] = process.argv.slice(2);
const cloud = process.env.CLOUD;
if (what === 'probe') {
  for (const name of ['gemini-4-hydrogen', 'gemini-4-carbon']) {
    await ask({ ...(await onGoogleCloud(cloud, name)), system: 'Answer with {"findings": []} and nothing else.', user: 'Hello.' });
    console.log(`${name} answers`);
  }
} else {
  const to = await onGoogleCloud(cloud, 'gemini-4-carbon');
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.RUNNER_TEMP || '/tmp', CAREFUL: process.env.CAREFUL || '', SASSY_LLM_KEY: to.key, SASSY_LLM_URL: to.url };
  const go = (...args) => spawnSync('node', args, { env, stdio: 'inherit' }).status;
  const a = go('test/review-eval.mjs', 'google/gemini-4-carbon', '1', 'google/gemini-4-hydrogen');
  const b = go(real, '.', project, '75747410698');
  process.exitCode = a || b;
}
