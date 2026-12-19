# <Project>

<One line: what this is.>

## Purpose

<What the product is for, in a sentence or two. A human writes this.>

## Sassy core 0.3: don't edit in place, override below

*[Sassy](https://github.com/lloyd/sassy) 0.3, by Lloyd Hilaiel: a minimal spec system of one README plus one statement of work (SOW) per change in flight. To override a rule, delete it here and write your own under Local rules.*

- **This README is the source of truth** for what this project is and why. *Why:* one source can't drift from itself.
- **One SOW per piece of work in `wip/`, opening with a TL;DR (Goal, Context, In, Out); when it's done or abandoned, fold what matters into this README and delete it.** *Why:* truth lives here, history in git.
- **A SOW's TL;DR runs 100 words at most, and the whole SOW 600 words at most.** *Why:* the approver can read what they approve.
- **If the code and this README disagree, that's a bug.** Fix one of them. *Why:* drift is what Sassy exists to stop.
- **The owner named under Local rules accepts every SOW, and every change to Purpose or the rules, before its work lands.** *Why:* humans decide, agents execute.
- **No documentation.** The only hand-maintained prose is this README and `wip/`; `CLAUDE.md` and `AGENTS.md` say only "read the README". Generated files are fine if one command rebuilds them. *Why:* every extra prose file is a place for drift to hide.
- **Comments say why, never what.** Required on every `unsafe` block and any non-obvious constant, workaround or math. Banned: commented-out code, TODOs, changelogs and SOW refs. *Why:* the code says what.
- **Commits for a SOW start their title with `[SOW <id>]`,** the id being the SOW's file name, `YYYYMMDD-slug`. *Why:* `git log --grep` is the archive.

## Local rules

1. **Owner:** <name> accepts SOWs and amendments.

## How it works

<What exists today: parts, flows, what is supported. Cite files. Keep the whole README under 10 minutes to read.>
