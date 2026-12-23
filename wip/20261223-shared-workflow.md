# One workflow every project can call

## TL;DR

**Goal:** A project gets Sassy in CI with a few lines that pin a version, and nothing to copy or keep in sync.

**Context:** Sassy keeps long-running agents from drifting. Projects run it from `main` today, so one merge here changes every project's CI at once.

**In:**
- A reusable GitHub workflow and a starter that calls it.
- Tool-only patch releases, such as 0.3.1.
- CI for this repo, through the same workflow.

**Out:**
- AI review, which is a second job in a later SOW.
- Other CI systems, which call the CLI.

## Decisions

- A reusable workflow, not a copied file: a copy is one more thing that drifts.
- The workflow checks out Sassy at its own commit, so the tag a project pins decides both the workflow and the checks.
- On a push it checks the pushed commits too, because a direct push to `main` skips the pull request.
- A patch release changes only the tools. The core block keeps its `0.3`, so no project has to touch its README.
- The starter lives in `templates/` with the pinned tag, and a test keeps that tag equal to `package.json`.

## Done when

- This repo's CI passes through the workflow, and another repo's does when it calls this branch.
- A bad commit in a pull request fails it.
- The README says how to add it and how to publish a patch.

## Plan

1. The workflow, starter, tests and README.
2. Close.
