import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { lintSow, countWords, validId } from '../lib/sow-lint.mjs';

const template = readFileSync(new URL('../templates/sow.md', import.meta.url), 'utf8');
const failing = (r) => r.checks.filter((c) => !c.ok).map((c) => c.id);

test('the template passes', () => {
  assert.deepEqual(failing(lintSow(template)), []);
});

test('every SOW in wip/ passes', () => {
  for (const f of readdirSync(new URL('../wip/', import.meta.url)).filter((f) => f.endsWith('.md'))) {
    const r = lintSow(readFileSync(new URL(`../wip/${f}`, import.meta.url), 'utf8'), { filename: `wip/${f}` });
    assert.deepEqual(failing(r), [], f);
  }
});

test('words are runs of letters or digits', () => {
  assert.equal(countWords('**Goal:** ship v0.2 — now, in `wip/`!'), 6);
});

test('IDs are real dates plus a slug', () => {
  assert.ok(validId('20261108-lora-improvements'));
  assert.ok(!validId('20261332-bad-date'));
  assert.ok(!validId('2026-11-08-lora'));
  assert.ok(!validId('20261108-Lora'));
});

test('a two-sentence goal fails', () => {
  const r = lintSow(template.replace(/\*\*Goal:\*\* .*/, '**Goal:** Do a thing. Then another.'));
  assert.deepEqual(failing(r), ['goal']);
});

test('four bullets in Out fails', () => {
  const r = lintSow(template.replace('- <What this does not include.>', '- a\n- b\n- c\n- d'));
  assert.deepEqual(failing(r), ['out']);
});

test('an empty Out fails: naming exclusions is half the scope', () => {
  const r = lintSow(template.replace('- <What this does not include.>', ''));
  assert.deepEqual(failing(r), ['out']);
});

test('a long TL;DR fails, and so does a long SOW', () => {
  const pad = ' word'.repeat(120);
  assert.ok(failing(lintSow(template.replace('<What this includes.>', pad))).includes('tldr-words'));
  assert.deepEqual(failing(lintSow(template + pad.repeat(5))), ['sow-words']);
});

test('TL;DR must come first and sections must exist', () => {
  const r = lintSow('# T\n\n## Plan\n1. x\n\n## TL;DR\n**Goal:** x.\n**Context:** y\n**In:**\n- a\n**Out:**\n- b\n');
  assert.deepEqual(failing(r), ['tldr', 'decisions', 'done-when']);
});

test('open questions block acceptance', () => {
  assert.deepEqual(failing(lintSow(template + '\n## Open questions\n- Which DB?\n')), ['open']);
  assert.deepEqual(failing(lintSow(template + '\n## Open questions\nNone.\n')), []);
});

test('headings inside code fences are ignored', () => {
  assert.deepEqual(failing(lintSow(template.replace('## Plan', '```\n## Not a section\n```\n\n## Plan'))), []);
});
