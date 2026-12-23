# Sassy

**Simple Anti-drift Spec SYstem.** Lightweight governance that lets long-horizon agents build your ideas without drift and cruft burying you.

## Purpose

Sassy is a spec process with two kinds of file: one README that states what is true now, and one statement of work (SOW) per change in flight, each readable in 20 seconds. This repo holds the spec, the tools that enforce it, and the site that explains it. It runs under its own rules.

## Sassy core 0.3: don't edit in place, override below

*[Sassy](https://github.com/lloyd/sassy) 0.3, by Lloyd Hilaiel: a minimal spec system of one README plus one statement of work (SOW) per change in flight. To override a rule, delete it here and write your own under Local rules.*

- **This README is the source of truth** for what this project is and why. *Why:* one source can't drift from itself.
- **One SOW per piece of work in `wip/`, opening with a TL;DR (Goal, Context, In, Out); when it's done or abandoned, fold what matters into this README and delete it.** *Why:* truth lives here, history in git.
- **A SOW's TL;DR runs 100 words at most, and the whole SOW 600 words at most.** *Why:* the approver can read what they approve.
- **If the code and this README disagree, that's a bug.** Fix one of them. *Why:* drift is what Sassy exists to stop.
- **The owner named under Local rules accepts every SOW, and every change to Purpose or the rules, before its work lands.** *Why:* humans decide, agents execute.
- **Comments say why, never what.** Required on every `unsafe` block and any non-obvious constant, workaround or math. Banned: commented-out code, TODOs, changelogs and SOW refs. *Why:* the code says what.
- **Commits for a SOW start their title with `[SOW <id>]`,** the id being the SOW's file name, `YYYYMMDD-slug`. *Why:* `git log --grep` is the archive.

## Local rules

1. **Owner:** Lloyd Hilaiel accepts SOWs and amendments.
2. **The spec is the product.** `spec/sassy.md` is the single source of the method. *Why:* one source cannot drift from itself.
3. **No documentation.** The only hand-maintained prose is this README, `wip/`, and the product files in `spec/` and `templates/`. `CLAUDE.md` and `AGENTS.md` say one thing: read the README. *Why:* every extra prose file is a place for drift to hide.
4. **Every commit leaves this README true.** *Why:* it is what agents read first.

## How it works

```
README.md        this file
spec/sassy.md    the spec, v0.3
templates/       starter README.md, sow.md and ci.yml for adopters
.github/workflows/sassy.yml  the workflow other projects call; ci.yml runs it here
lib/sow-lint.mjs the SOW linter; no dependencies, runs in Node and the browser
lib/tree-lint.mjs checks on the README, comments and commit messages
bin/sassy.mjs    CLI: lint, readme, docs, comments, commits, message, stale, check, hook
test/            node --test
site/            the GitHub Pages site: template, styles, interactive demos, build and publish
wip/             SOWs in flight (empty = nothing in flight)
```

- **Spec v0.3.** Every README carries the versioned core block verbatim; a project overrides a core rule by deleting it and writing its own under Local rules (spec section 9, R11). A SOW opens with a TL;DR (Goal, Context, In, Out) of 100 words at most, and the whole SOW is 600 words at most (section 4, R9, R10).
- **Versions.** Each spec version is a git tag `v<version>` with a GitHub release, and the tag holds that version's exact core block (spec section 9). A patch release, such as `v0.3.1`, changes only the tools: the spec and the core block keep their number, so projects change the tag they pin and nothing else.
- **Checks.** `npx sassy lint` checks every SOW in `wip/` against R9 and R10. `npx sassy readme` checks the README's sections, its core block word for word, that Local rules name an owner, and that every path it names under a tracked folder exists (R1, R11). `npx sassy commits <range>` checks `[SOW <id>]` titles, and that a commit deleting a SOW says it is done or why it was abandoned (R2, R6, R7). `npx sassy docs` finds stray prose. `npx sassy comments` finds TODOs and SOW refs in comments. `npm run check` runs all of them on this repo. Other projects run it with `npx github:lloyd/sassy#v0.3.1 check`.
- **Git hooks.** `npx github:lloyd/sassy#v0.3.1 hook` installs `pre-commit` and `commit-msg` hooks that run these checks on what is staged, all but stale SOWs. `--run '<command>'` adds a project's own, such as its formatter, and `--allow` works as in `check`. They use a copy of Sassy in the git directory, so they work offline; run it again to update. Each clone installs its own, so CI runs `check` too.
- **CI.** A project copies `templates/ci.yml` to `.github/workflows/sassy.yml`. It calls this repo's workflow at a pinned tag, which runs `check` from that same tag on the tree and on the commits in the pull request or push. `allow` takes the paths that may hold prose. Other CI systems run `npx github:lloyd/sassy#v0.3.1 check --base <ref>`.
- **Site.** `npm run build` renders `spec/sassy.md` into `dist/`, alongside the raw spec, templates and `llms.txt`. The page's demos (drift animation, file tree, lifecycle, 20-second challenge, live linter) are code in `site/app.js`, and the linter is `lib/sow-lint.mjs` itself. `npm run publish` commits `dist/` to the `gh-pages` branch, served at https://lloyd.github.io/sassy/. Nothing in `dist/` is edited by hand.
- **Publishing a version.** A version is published only when all four steps are done, in this order:
  1. Land it on `main` and push, with the version updated in `spec/sassy.md`, `package.json`, this README and `templates/README.md`. `npm run check` and `npm test` pass.
  2. Close every SOW, so `wip/` is empty.
  3. Tag that commit and push the tag: `git tag -a v<version> -m "Sassy <version>"`, then `git push origin v<version>`.
  4. Update the site from the tagged commit: `npm ci`, then `npm run publish`. Check that https://lloyd.github.io/sassy/ shows the new version.

  A patch release changes the version only in `package.json`, `package-lock.json`, `templates/ci.yml` and the commands in this README, and skips step 4 unless the site changed.
- **History.** Every change is findable: `git log -F --grep "[SOW <id>]"`. Closed SOWs live only in git.
