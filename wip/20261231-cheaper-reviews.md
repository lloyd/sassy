# Cheaper reviews: a small model first, a stronger one when judgment is needed

## TL;DR

**Goal:** A pull request is reviewed for less, and what needs judgment still gets the stronger model.

**Context:** Sassy keeps a README true with checks and an AI review. Most changes are fine, yet each review pays for the strongest model.

**In:**
- `first-model`: a cheaper model reads every change first and hands up what it isn't sure of
- `careful`: paths whose changes go straight to `model`
- A score for the pair on changes with known answers

**Out:**
- Which model or paths any project uses
- Fewer reviews, or shorter ones
- The core block

## Decisions

- Lloyd Hilaiel, 2026-12-31: "Let's use a cheaper model and escalate if any aspect of the change requires more sophisticated judgement?"
- The first model never has the last word on a problem. Anything it would report is handed up, and only the stronger model's findings reach the comment.
- Silence isn't certainty: an answer that doesn't say it is sure, can't be read or never came is handed up.
- Some changes are never left to the first model, whatever it says: the README's Purpose, core block and Local rules, workflows, material too long to show whole, and the paths a project lists.
- Paths decide, not words. A change can talk a model into anything, but it can't hide which files it touches.
- The comment names the model that read the change, and why it was handed up.
- With no `first-model`, nothing changes.

## Done when

- The pair catches every planted fault that the stronger model alone catches in `test/review-eval.mjs`
- Lloyd has seen what the pair catches, how often it hands up and what it costs, before a project switches
- Tests cover each reason for handing up

## Plan

1. The two readers, their tests and the score.
2. Score the pair, and adjust the first reader's prompt if it misses something.
3. Fold into the README, close and release as a patch.
