# Sassy

**Simple Anti-drift Spec SYstem**

| Version | Status | Date | Author |
|---|---|---|---|
| 0.3 | Draft | 2026-12-19 | Lloyd Hilaiel with Claude |

**Abstract.** Sassy is a spec process with two kinds of file: one README that states what is true now, and one statement of work (SOW) per change in flight. No other hand-maintained prose lives in the tree. Generated artifacts are fine. Every README carries Sassy's rules itself, in a versioned core block, so a project never reads upstream Sassy to know its rules.

**Status.** Version 0.3, a draft. It replaces 0.2 and changes one thing: Sassy is statically linked. Every README carries a verbatim, versioned core block of rules, and a project overrides a rule by deleting it from the block and writing its own below (section 9, R11). Version 0.2 left projects pointing upstream for part of their rules, so upstream changes reached them unreliably and nobody could make the rules their own. Version 0.2 made every SOW readable in 20 seconds; that stays.

## 1. Conventions

This document specifies the methodology. The key words **MUST**, **MUST NOT**, **SHOULD** and **MAY** are used as described in RFC 2119.

## 2. Principles

1. **Ephemeral, but stored in history.** SOWs are deleted when their work lands. Git keeps every one.
2. **Rigorous, but lightweight.** Every change is checked against the README, and the whole system is two kinds of file.
3. **Document the present.** The README says what is true now. SOWs say what is in flight now. No roadmaps, no decision archives.
4. **Front-load the decisions and the human part.** People argue, decide and set success criteria before any work lands. Agents execute.
5. **Readable in 20 seconds.** A busy approver who knows only the project's purpose can understand any SOW, and so can actually accept it. Context is restated, never linked.

## 3. Terminology

| Term | Meaning |
|---|---|
| **README** | The product's constitution: one file at the root, with four sections, Purpose, the Sassy core, Local rules and How it works. Readable in 10 minutes at a careful pace. |
| **Purpose** | What the product is for, in a sentence or two. |
| **Rules** | What must always hold, each with a one-line reason: the core block plus the Local rules. |
| **Core block** | The section headed `## Sassy core <version>`, pasted verbatim from a Sassy release (section 9). |
| **Local rules** | The project's own rules, below the core block. They name the owner, who may rule on amendments. |
| **How it works** | What exists today: parts, flows, what is supported. |
| **Amendment** | Any change to Purpose, the Local rules, or which core rules the block keeps. |
| **SOW** | A statement of work for one change: `wip/<id>.md`. |
| **SOW ID** | The date as `YYYYMMDD`, a hyphen and a slug, e.g. `20261108-lora-improvements`. No sequence numbers. IDs sort by date. |
| **`wip/`** | The folder of accepted SOWs whose work is in flight. Empty means nothing is in flight. |
| **Trivial change** | A change that does not alter the README. It needs no SOW. |
| **TL;DR** | The first section of every SOW: goal, context, in, out. 100 words at most; 20 seconds to read. |

A SOW has two halves. The human half holds the TL;DR, the decisions and the success criteria. The agent half holds the plan, as phases. Section 4 fixes the shape and the limits.

```
README.md                          Purpose, Sassy core, Local rules, How it works
wip/
  20261108-lora-improvements.md    the one change in flight
src/  tests/  ...                  code
```

*Figure 1. A Sassy project with one change in flight. Nothing else in the tree is hand-written prose.*

## 4. Shape of a SOW

A SOW is written for two readers. The approver reads the TL;DR and nothing else, and must be able to say yes or no. The agent reads all of it, plus the README.

```markdown
# <title>

## TL;DR

**Goal:** <one sentence: what is true when this is done>

**Context:** <the project's purpose in a clause, and why this change, now>

**In:**
- <1 to 3 bullets: what this includes>

**Out:**
- <1 to 3 bullets: what this does not include>

## Decisions
- <what was argued and settled, one line each>

## Done when
- <success criteria a reviewer can check>

## Plan
1. <phase: one commit, one line>
```

*Figure 2. The shape of a SOW. Human half: TL;DR, Decisions, Done when. Agent half: Plan.*

The TL;DR is fully self-contained. Someone approving SOWs across a hundred projects reads it knowing only what the project is for. So the Context restates that, briefly, and ties the change to the project's goals and rules. It never says "see the design doc" or "as discussed".

| Part | Limit |
|---|---|
| Goal | One sentence, 25 words at most |
| Context | 40 words at most |
| In | 1 to 3 bullets |
| Out | 1 to 3 bullets, never empty: naming what is excluded is half the scope |
| TL;DR | 100 words at most, about 20 seconds at reading speed |
| Whole SOW | 600 words at most |

*Table 1. Word limits. A word is any run of letters or digits; markdown punctuation does not count.*

The limits hold whether the work takes an hour or a month. A month of work that won't fit in 600 words is several SOWs. The agent half stays short because the agent reads the code: a plan names phases and what each must achieve, not how to type it.

## 5. Requirements

- **R1** A project **MUST** have exactly one README, with Purpose, the Sassy core block, Local rules and How it works.
- **R2** Every non-trivial change **MUST** have a SOW.
- **R3** A SOW **MUST** be accepted before any of its work lands. Work **MAY** be written before acceptance: the gate is on landing, not on typing.
- **R4** An amendment **MUST** be discussed with, and accepted by, the owner the Local rules name.
- **R5** Every commit **MUST** leave the README true. A commit that changes behavior updates How it works in the same commit.
- **R6** Every commit for a SOW **MUST** start its title with `[SOW <id>]`, then two spaces and the summary.
- **R7** A SOW **MUST** be deleted when its work is done or abandoned. The deleting commit says which, and why.
- **R8** Review **MUST NOT** resolve a contradiction with the README silently. Contradictions go to a human.
- **R9** A SOW **MUST** open with a TL;DR of Goal, Context, In and Out, understandable by someone who knows only the project's purpose (section 4).
- **R10** A SOW **MUST** stay within the word limits of Table 1, as written and as edited mid-flight, unless the project overrides the core length rule.
- **R11** The core block **MUST** match its stamped release word for word, except for whole rules deleted from it. A rule is changed only by deleting it there and writing the new rule under Local rules.

```
[SOW 20261108-lora-improvements]  Load LoRA adapters at startup
```

*Figure 3. A commit title under R6.*

## 6. Lifecycle of a SOW

A SOW is drafted in its own diff, lands in `wip/` when accepted, and is deleted by the commit that finishes or abandons the work.

1. **Draft.** The SOW goes up as its own diff. Drafts never land in the tree.
2. **Check.** The linter checks its shape and length. Review reads it against the README and every SOW in `wip/`. If it changes Purpose or Rules, it is an amendment and is discussed first.
3. **Accept.** A human reads the TL;DR, closes every open question and lands the SOW diff.
4. **Build.** Work lands in phases, one commit each, each keeping the README true (R5). If the plan changes, the SOW is edited in a diff.
5. **Close.** The final commit confirms the success criteria were met and deletes the SOW.
6. **Abandon** (alternative to 5). The SOW is deleted with `Abandoned: <reason>` in the commit message. Phases that already landed stay described in the README.

*Figure 4. The lifecycle. Acceptance is the human gate: nothing lands before it.*

Afterwards the SOW lives only in git history, and one command finds every commit that delivered it:

```
git log -F --grep "[SOW 20261108-lora-improvements]"
```

## 7. Enforcement

Git hooks and CI enforce the mechanical rules: the hooks before a commit exists, CI in case a clone has none. Review always reads the README, plus the SOW when one applies.

| Check | Run by | Fails when |
|---|---|---|
| **SOW ref present** | Hook, CI | A commit changes the README and its title has no `[SOW <id>]` prefix (R2, R6) |
| **SOW ref resolves** | Hook, CI | `[SOW <id>]` names a file not in `wip/` at that commit, or in the same stack |
| **No stray docs** | Hook, CI | Hand-written prose files appear outside the README and `wip/` |
| **SOW shape** | Hook, CI | A SOW in `wip/` lacks the TL;DR parts or the Decisions, Done when and Plan sections, or has open questions (R9) |
| **SOW length** | Hook, CI | A SOW breaks a limit in Table 1 (R10) |
| **SOW deletion explained** | Hook, CI | A commit deletes a SOW without its ID in the title, or without saying it is done or why it was abandoned (R7) |
| **README shape** | Hook, CI | A section is missing or out of order, or Local rules name no owner (R1) |
| **Core block intact** | Hook, CI | The core block differs from its stamped release by more than whole deleted rules (R11) |
| **README paths** | Hook, CI | The README names a path under a tracked folder that doesn't exist |
| **Banned comments** | Hook, CI | A comment holds a TODO or a SOW ref |
| **SOW draft** | Review | It breaks a Rule or changes Purpose without being flagged as an amendment |
| **Build commit** | Review | It departs from the SOW, breaks a Rule, or leaves How it works untrue |
| **Close-out** | Review | The success criteria are not shown to be met |
| **Trivial change** | Review | It changes behavior the README describes |
| **Stale SOW** | Periodic sweep | A SOW has sat in `wip/` for more than 30 days |
| **README drift** | Weekly audit (configurable) | How it works no longer matches the code. The audit opens fixes. |
| **README length** | Review | The README takes more than 10 minutes to read carefully. Prune before adding. |

*Table 2. Checks, who runs them, and when they fail.*

## 8. Workflows and edge cases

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
| A SOW won't fit in 600 words | It is more than one change. Split it into SOWs that each stand alone, and land them in order. |
| The approver can't follow the TL;DR | The SOW fails review (R9). Rewrite the Context; don't add a link. |
| You want a performance dashboard across the support matrix | The matrix is config and the bench harness is code, both in the tree. Results publish outside it, linked from the README. Thresholds that matter become CI gates. |

*Table 3. What happens when.*

## 9. The core block

Every Sassy project pastes the core block into its README, right after Purpose, and never rewords it. The block is the whole of what a project must follow, so a project never has to read upstream Sassy.

```markdown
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
```

*Figure 5. The core block for 0.3, exactly as pasted. It ends at the next `##` heading.*

- **Overriding.** To change or drop a core rule, delete the whole rule from the block and write whatever you want under Local rules. A rule missing from the block shows what was removed; no numbers or markers are needed.
- **The owner.** The core names no one, so the Local rules always start by naming the owner.
- **Versions.** Each Sassy version is a git tag `v<version>` and a GitHub release in the Sassy repository. The tag holds that version's exact core block. Versions 0.1 and 0.2 are tagged at the commits where their specs landed.

```markdown
## Local rules

1. **Owner:** Dana Reyes accepts SOWs and amendments.
2. **A SOW's TL;DR runs 100 words at most, and the whole SOW 1,000 words at most.** *Why:* this project's SOWs carry hardware matrices.
```

*Figure 6. Local rules that name the owner and replace the core length rule, which this project deleted from its block.*

## 10. Products and derivatives

One product, one README.

- **Augmenting a product** (for example, adding LoRA and fine-tuning to the Rust inference stack) changes its Purpose, so it is an amendment to that README.
- **A derivative product** (for example, a training-only tool built on the inference stack) gets its own README and its own `wip/`.

A derivative inherits nothing. Its README carries its own core block and Local rules, and names the parent only as a dependency.

## 11. New projects, adoption and upgrades

A new project, a retrofit of an existing codebase and an upgrade to a later Sassy version run the same five steps, and land as one SOW the owner accepts. Only the starting point differs.

1. **Find the core.** Look for a heading that starts `## Sassy core <version>` in the README. None means new or retrofit; one means upgrade.
2. **Check it against its stamp.** Compare the block with the text at that version's tag. Whole deleted rules are allowed. Any other difference is an edit in place: flag it, and the owner moves it to Local rules or drops it.
3. **Paste the new core.** Replace the whole block with the target version's text, or insert it after Purpose. Then delete again each core rule that was missing from the old block, but only if its text is unchanged since the old version. If it changed, ask the owner.
4. **Reconcile the rules.** Read every local rule, and in a retrofit every convention the repo already has, against the new core:
    - **Covered by the core:** delete it.
    - **Conflicts with a rule still in the core:** ask the owner, then delete that core rule or drop the local one.
    - **Anything else:** keep it under Local rules. In a retrofit an agent proposes rules the code seems to follow, each with evidence of where it holds and where it breaks, and the owner keeps, rejects or adopts each as a goal.
5. **Audit for drift.** Hold How it works against the code. Each mismatch becomes a fix, a question for the owner, or a SOW. Conflicts are always questions for a human, never silent fixes.

| Start | Step 1 finds | What the pass does |
|---|---|---|
| New project | No core | A human writes Purpose; paste the core; name the owner under Local rules. Steps 2, 4 and 5 have nothing to do. |
| Retrofit | No core | A human writes Purpose; paste the core; turn existing conventions (old README rules, `CLAUDE.md`, `AGENTS.md`, stray docs) into local rules or delete them; an agent writes How it works, citing files. Step 5 is the drift audit. |
| Upgrade | An older core | Run all five steps. Step 4 is where conflicts with the new version surface. |

*Table 4. Where each kind of pass starts.*

The README lands describing the codebase as it is, before any new feature. The first real change then tests the process.
