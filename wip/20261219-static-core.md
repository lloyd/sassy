# Sassy 0.3: a statically linked core

## TL;DR

**Goal:** Every Sassy README carries the core rules itself, so a project never reads upstream Sassy to know its rules.

**Context:** Sassy is a two-file spec process. In 0.2, projects pointed upstream for part of their rules, so upstream changes reached them unreliably and nobody could make the rules their own.

**In:**
- Spec 0.3: a verbatim, versioned core block, Local rules, and one procedure for new, retrofit and upgrade.
- README template, this README and the site, all moved to 0.3.

**Out:**
- Tooling that checks the core block against its tag.
- Tags and releases, which the owner makes.

## Decisions

- The core block holds eight rules: the 0.2 defaults, the SOW lifecycle and limits, the drift rule and the owner rule.
- The core heading carries its version and says: don't edit in place, override below.
- Overriding means deleting a whole rule from the block and writing your own under Local rules. No numbers or markers.
- New project, retrofit and upgrade run one five-step procedure.
- Each version is a git tag and a GitHub release; v0.1 and v0.2 get tagged after the fact.

## Done when

- `spec/sassy.md` is v0.3 and the site builds from it.
- `templates/README.md` and this README carry the 0.3 core block verbatim.
- `npm run check` and `npm test` pass.

## Plan

1. Land spec 0.3, the README template and this README.
2. Update the site's hand-written pages for 0.3.
3. Close: confirm the criteria and delete this SOW.
