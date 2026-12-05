# Sassy

**Simple Anti-drift Spec SYstem**

| Version | Status | Date | Author |
|---|---|---|---|
| 0.1 | Draft | 2026-11-08 | Lloyd Hilaiel with Claude |

**Abstract.** Sassy is a spec process with two kinds of file: one README that states what is true now, and one statement of work (SOW) per change in flight. No other hand-maintained prose lives in the tree. Generated artifacts are fine.

**Status.** Version 0.1, a draft. It replaces the November 7 draft and changes two things: SOW IDs are `YYYYMMDD-<slug>`, and commits carry their SOW as a `[SOW <id>]` prefix on the title.

## 1. Conventions

This document specifies the methodology. The key words **MUST**, **MUST NOT**, **SHOULD** and **MAY** are used as described in RFC 2119.

## 2. Principles

1. **Ephemeral, but stored in history.** SOWs are deleted when their work lands. Git keeps every one.
2. **Rigorous, but lightweight.** Every change is checked against the README, and the whole system is two kinds of file.
3. **Document the present.** The README says what is true now. SOWs say what is in flight now. No roadmaps, no decision archives.
4. **Front-load the decisions and the human part.** People argue, decide and set success criteria before any work lands. Agents execute.

## 3. Terminology

| Term | Meaning |
|---|---|
| **README** | The product's constitution: one file at the root, with three sections, Purpose, Rules and How it works. Readable in 10 minutes at a careful pace. |
| **Purpose** | What the product is for, in a sentence or two. |
| **Rules** | What must always hold, each with a one-line reason. Includes who may rule on amendments. |
| **How it works** | What exists today: parts, flows, what is supported. |
| **Amendment** | Any change to Purpose or Rules. |
| **SOW** | A statement of work for one change: `wip/<id>.md`. |
| **SOW ID** | The date as `YYYYMMDD`, a hyphen and a slug, e.g. `20261108-lora-improvements`. No sequence numbers. IDs sort by date. |
| **`wip/`** | The folder of accepted SOWs whose work is in flight. Empty means nothing is in flight. |
| **Trivial change** | A change that does not alter the README. It needs no SOW. |

A SOW has two halves. The human half, a page or two, holds why, what is out of scope, the decisions and the success criteria. The agent half holds the plan, as phases.

```
README.md                          Purpose, Rules, How it works
wip/
  20261108-lora-improvements.md    the one change in flight
src/  tests/  ...                  code
```

*Figure 1. A Sassy project with one change in flight. Nothing else in the tree is hand-written prose.*

## 4. Requirements

- **R1** A project **MUST** have exactly one README, with Purpose, Rules and How it works.
- **R2** Every non-trivial change **MUST** have a SOW.
- **R3** A SOW **MUST** be accepted before any of its work lands. Work **MAY** be written before acceptance: the gate is on landing, not on typing.
- **R4** An amendment **MUST** be discussed with, and accepted by, whoever the README names as able to rule.
- **R5** Every commit **MUST** leave the README true. A commit that changes behavior updates How it works in the same commit.
- **R6** Every commit for a SOW **MUST** start its title with `[SOW <id>]`, then two spaces and the summary.
- **R7** A SOW **MUST** be deleted when its work is done or abandoned. The deleting commit says which, and why.
- **R8** Review **MUST NOT** resolve a contradiction with the README silently. Contradictions go to a human.

```
[SOW 20261108-lora-improvements]  Load LoRA adapters at startup
```

*Figure 2. A commit title under R6.*

## 5. Lifecycle of a SOW

A SOW is drafted in its own diff, lands in `wip/` when accepted, and is deleted by the commit that finishes or abandons the work.

1. **Draft.** The SOW goes up as its own diff. Drafts never land in the tree.
2. **Check.** Review reads it against the README and every SOW in `wip/`. If it changes Purpose or Rules, it is an amendment and is discussed first.
3. **Accept.** A human closes every open question and lands the SOW diff.
4. **Build.** Work lands in phases, one commit each, each keeping the README true (R5). If the plan changes, the SOW is edited in a diff.
5. **Close.** The final commit confirms the success criteria were met and deletes the SOW.
6. **Abandon** (alternative to 5). The SOW is deleted with `Abandoned: <reason>` in the commit message. Phases that already landed stay described in the README.

*Figure 3. The lifecycle. Acceptance is the human gate: nothing lands before it.*

Afterwards the SOW lives only in git history, and one command finds every commit that delivered it:

```
git log -F --grep "[SOW 20261108-lora-improvements]"
```

## 6. Enforcement

CI enforces the mechanical rules. Review always reads the README, plus the SOW when one applies.

| Check | Run by | Fails when |
|---|---|---|
| **SOW ref present** | CI | A commit changes the README and its title has no `[SOW <id>]` prefix (R2, R6) |
| **SOW ref resolves** | CI | `[SOW <id>]` names a file not in `wip/` at that commit, or in the same stack |
| **No stray docs** | CI | Hand-written prose files appear outside the README and `wip/` |
| **SOW draft** | Review | It breaks a Rule or changes Purpose without being flagged as an amendment |
| **Build commit** | Review | It departs from the SOW, breaks a Rule, or leaves How it works untrue |
| **Close-out** | Review | The success criteria are not shown to be met |
| **Trivial change** | Review | It changes behavior the README describes |
| **Stale SOW** | Periodic sweep | A SOW has sat in `wip/` for more than 30 days |
| **README drift** | Weekly audit (configurable) | How it works no longer matches the code. The audit opens fixes. |
| **README length** | Review | The README takes more than 10 minutes to read carefully. Prune before adding. |

*Table 1. Checks, who runs them, and when they fail.*

## 7. Workflows and edge cases

| Scenario | What happens |
|---|---|
| A large commit lands with no SOW ref | CI blocks it. The author writes the SOW after the fact and stacks it underneath. |
| All the work was done first (a prototype or overnight run) | Allowed. The stack is SOW, then work, then deletion. The SOW diff is accepted on its own before the rest lands (R3). |
| A multi-phase SOW is half built | The README already describes the landed phases (R5). Reverting a phase reverts its README change with it. |
| Two SOWs touch the same area | Each review reads every SOW in `wip/`. A README merge conflict is the signal, and a human resolves it. |
| Two SOWs pick the same ID | Date plus slug makes this rare. On a clash, rename the later one before it lands. |
| Work stalls | Delete the SOW with `Abandoned: <reason>`. Nothing is left half-explained. |
| A SOW sits in `wip/` for more than 30 days | The sweep flags it. Finish it, cut its scope, or abandon it. |
| A decision changes mid-flight | Edit the SOW in a diff. If the change touches Purpose or Rules, it becomes an amendment (R4). |
| A one-line bug fix | Trivial: no SOW, unless it changes what the README says. |
| You want a performance dashboard across the support matrix | The matrix is config and the bench harness is code, both in the tree. Results publish outside it, linked from the README. Thresholds that matter become CI gates. |

*Table 2. What happens when.*

## 8. Default README rules

Every Sassy project starts with these in its Rules section. A project **MAY** amend them like any other rule.

1. **No documentation.** The only hand-maintained prose in the tree is the README and `wip/`. No design docs, notes, decision records or per-folder READMEs. Agent instruction files (`CLAUDE.md`, `AGENTS.md`) say one thing: read the README. Generated artifacts (benchmark results, dashboards, API references) are allowed if one command regenerates them and nobody edits them by hand. They usually belong outside the tree, published by CI, with the README linking to them.
2. **Comments say why, never what.**
   - **Required** where the code can't speak for itself: the safety argument on every `unsafe` block, and the reason behind a non-obvious constant, workaround or piece of math.
   - **Banned:** commented-out code, TODOs (do it or write a SOW), changelogs, and references to SOWs.
3. **SOW refs live in commit titles only,** never in code or comments.

## 9. Products and derivatives

One product, one README.

- **Augmenting a product** (for example, adding LoRA and fine-tuning to the Rust inference stack) changes its Purpose, so it is an amendment to that README.
- **A derivative product** (for example, a training-only tool built on the inference stack) gets its own README and its own `wip/`.

A derivative inherits nothing. Its README states its own rules in full and names the parent only as a dependency.

## 10. Adopting Sassy on an existing codebase

The first SOW of an adoption is the README itself, written from the code as it stands today.

1. **Purpose: a human writes it.** Intent can't be read from code.
2. **Rules: seed, then mine.** Start with the rules already held. An agent proposes others the code seems to follow, each with evidence of where it holds and where it breaks. A human rules on each:
   - **Keep:** it becomes a rule.
   - **Reject:** it was an accident.
   - **Adopt as a goal:** it becomes a rule, and fixing the code that breaks it becomes the next SOW.
3. **How it works: an agent writes it, citing files.** A fresh agent checks it against the code.
4. **Conflicts become questions for a human,** never silent fixes.
5. **Delete everything else.** Existing design docs and notes are folded into the README or removed.

The README lands describing the codebase as it is, before any new feature. The first real change then tests the process.
