# A review runs without a stored key, and never passes when it couldn't run

## TL;DR

**Goal:** A pull request's AI review keeps running, and one that couldn't run doesn't pass.

**Context:** Sassy can ask a model to review pull requests. A key with no credit left stopped the reviews, and the job stayed green beside an older "no problems found".

**In:**
- Reach Gemini through a Google Cloud project, with no stored key.
- A review that can't run fails, and its comment says why.
- Fewer wasted reviews. Release it as 0.3.5.

**Out:**
- What the review looks for, and whether its findings block.
- Forks, which get no review.

## Decisions

- **Keys work as before.**
- **A newer commit cancels the review of the one it replaced.**
- **GitHub vouches for the job.** Google swaps that for a key that lasts minutes, so there is nothing to leak or renew.
- **Fail, not only warn.** A warning inside a green check was missed.
- **The comment names the commit** it read, and replaces the older one.
- **Drafts are reviewed unless a project opts out,** because skipping them needs its workflow to run when a draft becomes ready.
- **A deleted file is named, not quoted.** Its lines cost money and are no longer true or false.

## Done when

- This pull request is reviewed through Google Cloud.
- A test runs the workflow's own step with a model that refuses: it fails, with the comment.
- A review with a key behaves as before.

## Plan

1. The sign-in, the step, their tests and the README.
2. Close, tag and release.
