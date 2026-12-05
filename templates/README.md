# <Project>

<One line: what this is.>

## Purpose

<What the product is for, in a sentence or two. A human writes this.>

## Rules

1. **No documentation.** The only hand-maintained prose in the tree is this README and `wip/`. No design docs, notes, decision records or per-folder READMEs. `CLAUDE.md` and `AGENTS.md` say one thing: read the README. Generated artifacts are allowed if one command regenerates them and nobody edits them by hand. *Why:* every extra prose file is a place for drift to hide.
2. **Comments say why, never what.** Required for the safety argument on every `unsafe` block and the reason behind a non-obvious constant, workaround or piece of math. Banned: commented-out code, TODOs (do it or write a SOW), changelogs, and references to SOWs. *Why:* the code says what.
3. **SOW refs live in commit titles only,** never in code or comments. *Why:* `git log --grep` is the archive.
4. **Every non-trivial change has a SOW** in `wip/`, shaped and sized per Sassy v0.2: a 20-second TL;DR, 600 words at most. *Why:* the approver must be able to read what they approve.
5. **Who rules:** <name> accepts SOWs and amendments to Purpose and Rules.

## How it works

<What exists today: parts, flows, what is supported. Cite files. Keep the whole README under 10 minutes to read.>
