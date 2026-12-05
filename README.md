# Sassy

**Simple Anti-drift Spec SYstem.** Lightweight governance that lets long-horizon agents build your ideas without drift and cruft burying you.

## Purpose

Sassy is a spec process with two kinds of file: one README that states what is true now, and one statement of work (SOW) per change in flight, each readable in 20 seconds. This repo holds the spec, the tools that enforce it, and the site that explains it. It runs under its own rules.

## Rules

1. **The spec is the product.** `spec/sassy.md` is the single source of the method. *Why:* one source cannot drift from itself.
2. **No documentation.** The only hand-maintained prose is this README, `wip/`, and the product files in `spec/` and `templates/`. `CLAUDE.md` and `AGENTS.md` say one thing: read the README. *Why:* every extra prose file is a place for drift to hide. (Amends default rule 1 to name the product files.)
3. **Comments say why, never what.** No commented-out code, TODOs, changelogs or SOW references in code. *Why:* the code says what; history says when.
4. **SOW refs live in commit titles only.** *Why:* `git log --grep` is the archive.
5. **Every commit leaves this README true.** *Why:* it is what agents read first.
6. **Who rules:** Lloyd Hilaiel accepts SOWs and amendments.

## How it works

```
README.md        this file
spec/sassy.md    the spec, v0.2
templates/       starter README.md and sow.md for adopters
lib/sow-lint.mjs the SOW linter; no dependencies, runs in Node and the browser
bin/sassy.mjs    CLI: lint, commits, docs, stale, check
test/            node --test
site/            the GitHub Pages site: template, styles, interactive demos, build and publish
wip/             SOWs in flight (empty = nothing in flight)
```

- **Spec v0.2.** A SOW opens with a TL;DR (Goal, Context, In, Out) of 100 words at most, and the whole SOW is 600 words at most (spec section 4, R9, R10).

- **Checks.** `npx sassy lint` checks every SOW in `wip/` against R9 and R10. `npx sassy commits <range>` checks `[SOW <id>]` titles (R2, R6). `npx sassy docs` finds stray prose. `npm run check` runs all of them on this repo. Other projects run it with `npx github:lloyd/sassy check`.
- **Site.** `npm run build` renders `spec/sassy.md` into `dist/`, alongside the raw spec, templates and `llms.txt`. The page's demos (drift animation, file tree, lifecycle, 20-second challenge, live linter) are code in `site/app.js`, and the linter is `lib/sow-lint.mjs` itself. `npm run publish` commits `dist/` to the `gh-pages` branch, served at https://lloyd.github.io/sassy/. Nothing in `dist/` is edited by hand.
- **History.** Every change is findable: `git log -F --grep "[SOW <id>]"`. Closed SOWs live only in git.
