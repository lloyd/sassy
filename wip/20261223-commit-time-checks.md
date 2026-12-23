# Check at commit time everything that needs no judgment

## TL;DR

**Goal:** Every Sassy rule a program can judge reliably is checked on each commit and again in CI.

**Context:** Sassy keeps long-running agents from drifting. Its tools check SOW shape and commit titles, but only in CI, and the core block and README are left to review.

**In:**
- Checks for the README, comments and SOW deletions.
- `sassy hook`, which installs git hooks.

**Out:**
- Anything that needs a model or a person's judgment.
- Changes to the core block.

## Decisions

- A check ships only if it is right nearly every time. A noisy gate gets bypassed.
- A README path counts as dead only under a tracked top-level folder, so other repos' paths and URLs never fail.
- TODOs and SOW refs count only inside comments.
- The hooks judge the staged tree, not the working copy, because that is what the commit holds.
- The hooks run a copy of Sassy kept in the git directory, so commits need no network and no version changes by surprise.
- Formatters differ by project, so `--run` takes any command.
- Stale SOWs fail CI but not a commit: the commit may be the one that fixes them.
- A README on another core version fails, and says to upgrade the block or pin a tag.

## Done when

- Each check has a test that breaks it on purpose.
- A test commits through the installed hooks in a real repo.
- LeastResistance, Toolapalooza, lantern and OpposableThumbs pass once on core 0.3.

## Plan

1. The checks, the hooks, their tests, the README and the spec's Table 2.
2. Close.
