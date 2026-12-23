import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, believe, endpoint, material, render } from '../lib/review.mjs';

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
  await assert.rejects(ask({ ...o, model: 'gpt-x', fetchFn: server([401, { error: 'no' }]) }), (e) => /401/.test(e.message) && !/k-secret/.test(e.message));
});
