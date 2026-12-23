# Any spacing after a SOW ID

## TL;DR

**Goal:** A commit title is fine however many spaces follow `[SOW <id>]`.

**Context:** Sassy keeps agents from drifting. R6 demands exactly two spaces there, and the checks reject anything else. That blocks good commits and catches no drift.

**In:**
- R6, its check and the tests.
- Patch release `v0.3.3`.

**Out:**
- The core block, which never mentioned spacing.
- The `[SOW <id>]` prefix itself, which stays required.

## Decisions

- The spec changes, not only the check, so the two agree.
- It stays 0.3: every title that passed still passes, and no README changes.

## Done when

- Titles with no space, one, two or three pass, and a title with no summary fails.

## Plan

1. The spec, check, tests and version.
2. Close.
