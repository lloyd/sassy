import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, believe, endpoint, material, onGoogleCloud, render } from '../lib/review.mjs';

const src = '===== README.md =====\nThe default is 1.\n===== Diff =====\n-let min = 1;\n+let min = 3;\n';
const finding = (o = {}) => ({ kind: 'readme-drift', problem: 'The default is now 3.', evidence: [{ file: 'README.md', quote: 'The default is 1.' }, { file: 'a.js', quote: 'let min = 3;' }], ...o });
const reply = (...findings) => `\`\`\`json\n${JSON.stringify({ findings })}\n\`\`\``;

test('a model name picks its API, and a URL overrides it', () => {
  assert.equal(endpoint('claude-x').api, 'anthropic');
  assert.match(endpoint('gemini-x').url, /googleapis/);
  assert.match(endpoint('gpt-x').url, /openai\.com/);
  assert.deepEqual(endpoint('claude-x', { url: 'http://localhost:1/v1/' }), { api: 'openai', url: 'http://localhost:1/v1' });
  assert.equal(endpoint('m', { url: 'http://x', api: 'anthropic' }).api, 'anthropic');
  assert.throws(() => endpoint('m', { api: 'other' }));
});

test('only findings with real quotes are believed', () => {
  assert.equal(believe(reply(finding()), src).kept.length, 1);
  assert.equal(believe(reply(finding({ evidence: [{ file: 'README.md', quote: 'The default is 9.' }] })), src).dropped.length, 1);
  assert.equal(believe(reply(finding({ evidence: [] })), src).dropped.length, 1);
  assert.equal(believe(reply(finding({ kind: 'style' })), src).dropped.length, 1);
  assert.equal(believe(reply(finding({ evidence: [{ file: 'a.js', quote: 'let min = 3;' }] })), src).dropped.length, 1, 'drift must quote the README');
  assert.deepEqual(believe('{"findings": []}', src), { kept: [], dropped: [] });
  assert.throws(() => believe('Looks good to me!', src));
});

test('a comment cannot ping, link or load anything', () => {
  const md = render({ kept: [finding({ problem: 'Ask @ada, see [this](https://a.b) ![x](https://c.d/i.png) <img src=x>' })], dropped: [] }, { model: 'm' });
  assert.doesNotMatch(md, /@ada|https?:|<img|\]\(/);
});

test('long material says what was cut', () => {
  assert.match(material({ readme: 'r', sows: [], messages: 'm', diff: 'd'.repeat(50) }, 10), /cut: 40 more/);
});

test('both APIs are spoken, busy servers retried, and errors never show the key', async () => {
  const seen = [];
  const server = (...answers) => async (url, o) => { seen.push([url, o]); const [status, body] = answers.shift(); return new Response(JSON.stringify(body), { status }); };
  const o = { key: 'k-secret', system: 's', user: 'u', wait: 0 };
  assert.equal(await ask({ ...o, model: 'claude-x', fetchFn: server([529, {}], [200, { content: [{ type: 'text', text: 'hi' }] }]) }), 'hi');
  assert.equal(seen[0][1].headers['x-api-key'], 'k-secret');
  assert.equal(await ask({ ...o, model: 'gemini-x', fetchFn: server([200, { choices: [{ message: { content: 'yo' } }] }]) }), 'yo');
  assert.equal(seen[2][1].headers.authorization, 'Bearer k-secret');
  await assert.rejects(ask({ ...o, model: 'gemini-x', fetchFn: server([402, [{ error: { message: 'No credit.' } }]]) }), /answered 402: No credit\.$/);
  await assert.rejects(ask({ ...o, model: 'gpt-x', fetchFn: server([401, { error: 'no' }]) }), (e) => /401/.test(e.message) && !/k-secret/.test(e.message));
});

test('Google Cloud is reached with an identity from GitHub and no stored key', async () => {
  const provider = 'projects/123/locations/global/workloadIdentityPools/github/providers/sassy';
  const env = { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://github.test/token?v=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'job' };
  const seen = [];
  const server = (...answers) => async (url, o) => { seen.push([url, o]); const [status, body] = answers.shift(); return new Response(JSON.stringify(body), { status }); };
  const to = await onGoogleCloud(provider, 'gemini-x', { env, fetchFn: server([200, { value: 'who' }], [200, { access_token: 'short' }]) });
  assert.deepEqual(to, { model: 'google/gemini-x', key: 'short', api: 'openai', url: 'https://aiplatform.googleapis.com/v1/projects/123/locations/global/endpoints/openapi' });
  assert.equal(seen[0][0], `https://github.test/token?v=1&audience=${encodeURIComponent(`https://iam.googleapis.com/${provider}`)}`);
  assert.equal(seen[0][1].headers.authorization, 'Bearer job');
  assert.equal(JSON.parse(seen[1][1].body).subjectToken, 'who');
  assert.equal(JSON.parse(seen[1][1].body).audience, `//iam.googleapis.com/${provider}`);
  await assert.rejects(onGoogleCloud(provider, 'gemini-x', { env: {} }), /id-token: write/);
  await assert.rejects(onGoogleCloud('abracade', 'gemini-x', { env }), /google-cloud is projects/);
  await assert.rejects(onGoogleCloud(provider, 'gemini-x', { env, fetchFn: server([200, { value: 'who' }], [403, { error: 'not trusted' }]) }), (e) => /sign-in answered 403/.test(e.message) && !/who/.test(e.message));
});
