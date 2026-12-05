# Sassy v0.2: every SOW readable in 20 seconds

## TL;DR

**Goal:** Make any SOW understandable and approvable in 20 seconds by someone who knows only the project's purpose.

**Context:** Sassy works, but v0.1 SOWs grew long. The human gate (accept) only fights drift if a busy approver can actually read what they approve.

**In:**
- A fixed TL;DR: goal, context, in scope, out of scope.
- Hard word limits, checked by a linter in CI and in the browser.

**Out:**
- No new file kinds or new lifecycle steps.
- No limits on code, only on SOW prose.

## Decisions

- TL;DR: one-sentence goal (25 words max), context, 1-3 "In", 1-3 "Out", 100 words total.
- Whole SOW: 600 words max. Bigger work splits into more SOWs.
- Context is restated in every SOW; never "see other doc".

## Done when

- Spec v0.2 states the shape (R9) and the limits (R10).
- `npx sassy lint` passes on both SOWs in this repo and fails on a bad one.
- The site has a live linter with a 20-second read meter.

## Plan

1. Spec v0.2 and a SOW template.
2. Linter: one module, used by the CLI and the site.
3. Close this SOW once the site ships the linter.
