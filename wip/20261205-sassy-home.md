# Sassy gets a home

## TL;DR

**Goal:** Publish Sassy as an open source project with a site that makes the method obvious in five minutes.

**Context:** Sassy keeps long-horizon agent work from drifting: one README states what is true, one SOW per change in flight. It has worked well; it now needs a public home, run by its own rules.

**In:**
- This repo, run under Sassy: README, spec, templates.
- A designed, interactive site on GitHub Pages, generated from the spec.

**Out:**
- No hand-written copy of the spec on the site; the spec renders from one file.
- No docs folder, tracker or changelog.

## Decisions

- The spec and templates are the product here, so they are not "documentation" under default rule 1. The README says so as an amended rule.
- The site is a generated artifact: one command builds it, CI-free publish to the `gh-pages` branch.
- Owner: Lloyd Hilaiel rules on amendments.

## Done when

- `main` holds README, spec, templates and site source; `wip/` is empty.
- The site is live on GitHub Pages and renders the current spec.

## Plan

1. README and spec v0.1 land as written.
2. Site: hero, two-file tree, lifecycle walkthrough, full spec with contents.
3. Publish to `gh-pages`; close this SOW.
