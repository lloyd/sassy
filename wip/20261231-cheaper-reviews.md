# Cheaper reviews: finished changes only, a small model first

## TL;DR

**Goal:** A pull request is reviewed for less, and what needs judgment still gets the stronger model.

**Context:** Sassy keeps a README true with checks and an AI review. Most changes are fine, yet every push pays for the strongest model.

**In:**
- `review-once`: a change is read when it's marked ready, and never lands unread
- `first-model`: a cheaper model reads first and hands up what it isn't sure of; `careful` paths go straight to `model`
- A score for the pair on changes with known answers

**Out:**
- Which model or paths any project uses
- The core block

## Decisions

- Lloyd Hilaiel, 2026-12-31: "Let's use a cheaper model and escalate if any aspect of the change requires more sophisticated judgement?"
- The first model never has the last word on a problem. Anything it would report is handed up, and only the stronger model's findings reach the comment.
- Silence isn't certainty: an answer that doesn't say it is sure, can't be read or never came is handed up.
- Some changes are never left to the first model, whatever it says: the README's Purpose, core block and Local rules, workflows, material too long to show whole, and the paths a project lists.
- Paths decide, not words. A change can talk a model into anything, but it can't hide which files it touches.
- The comment names the model that read the change, and why it was handed up.
- Lloyd Hilaiel, 2026-12-31: "Finished version only". Marking a pull request ready says it is finished, which GitHub already has a button for.
- A push after that isn't read and isn't passed: the check fails and says how to have it read. A merge that leaves the change's own files as they were read passes, since there is nothing new to read.
- With neither input, nothing changes.

## Done when

- The pair catches every planted fault that the stronger model alone catches in `test/review-eval.mjs`
- Lloyd has seen what the pair catches, how often it hands up and what it costs, before a project switches
- Tests cover each reason for handing up, and each way a push could land unread

## Plan

1. The two readers, their tests and the score.
2. Score the pair, and adjust the first reader's prompt if it misses something.
3. Fold into the README, close and release as a patch.
