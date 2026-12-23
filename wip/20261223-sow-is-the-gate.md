# The SOW is the gate

## TL;DR

**Goal:** Lloyd reviews only SOWs; once one is accepted, its work merges when it matches the SOW and passes the checks.

**Context:** Sassy keeps agents from drifting. Today a SOW and its work arrive in one pull request, and nothing checks that the SOW was accepted.

**In:**
- SOWs land first, in their own pull request.
- A check that work has an accepted SOW.
- An AI review that blocks.

**Out:**
- Changes to the core block.
- AI approval of SOWs.

## Decisions

- **Accepted means on `main`.** A pull request that adds a SOW holds nothing else, and Lloyd's approval lands it. Work then cites a SOW that `main` already has.
- **The accepted text is what counts.** Checks and the review read the SOW from `main`. Changing its Goal, In, Out or Done when needs a new approval; Decisions and Plan can change as work goes.
- **Rule changes are accepted in the SOW,** which quotes the new wording. The work must match it word for word.
- **The review blocks.** It asks whether the work stays inside the SOW, meets Done when and keeps the README true. In tests it raised no false alarms on 28 good changes. The agent fixes what it finds; if the agent thinks a finding is wrong, Lloyd decides.
- **Small fixes need no SOW.** They merge on checks alone, unless the review says they needed one.
- **Agents get their own GitHub identity,** an app that can open and merge pull requests but can't approve a SOW. Without it, agents act as Lloyd, and an approval proves nothing. Lloyd creates and installs the app.
- **Projects opt in** with `sow-gate: true` in the workflow, so nobody else's CI changes.

## Done when

- A pull request with work fails if its SOW isn't on `main`, or if it changes the accepted parts.
- A pull request that adds a SOW can't merge until Lloyd approves it, even when an agent opened it.
- Work outside its SOW is blocked, and good work merges with no action from Lloyd. Both are shown on a real pull request.
- The scored set covers the new cases, and the model still passes every good change.
- All five repos have it on, and their local rule describes it.

## Plan

1. The check and the blocking review, with tests, behind `sow-gate`.
2. The agents' app, and approval of SOW pull requests.
3. Release, then turn it on in sassy, then the other four.
4. Close.
