# The check downloads only what it reads

## TL;DR

**Goal:** Sassy's jobs take seconds in a project full of pictures, not a minute.

**Context:** The shared workflow downloads every file for each of its two jobs. In a large project that takes 33 to 63 seconds a job, and neither job reads a picture.

**In:**
- Both jobs download only what they read.
- Release it as 0.3.4.

**Out:**
- What the check and the review look for.
- The spec and the core block.

## Decisions

- **Leave files out by their ending,** not take prose alone: the check on comments reads every source file.
- **The review's model step never holds the token.** An earlier step fetches what the review needs.

## Done when

- In a large project, `check` and `review` download in 5 seconds or less each.
- `check` gives the same output as 0.3.3, and the review gets the same prompt.
- A test runs the commit check in a clone without old contents.

## Plan

1. The change and its test, timed on a real pull request.
2. Close, tag and release.
