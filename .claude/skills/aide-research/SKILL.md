---
name: aide-research
description: >
  Research phase of the AIDE pipeline: the orchestrator captures the research questions with the user, the aide-domain-expert agent gathers cited evidence into a brain research note, and the aide-research-scorer agent grades it against the brain's research rubric without web access; on request, the aide-research-auditor agent re-checks notes past their freshness window. Use when the spec writer signals research is needed and the orchestrator delegates it, or when the user asks /aide to research a topic, score a research note or audit old research.
user-invocable: false
---

# aide-research — Research Phase (Optional)

> **Run by:** the orchestrator. It holds the capture interview itself and delegates every other step: gather to `aide-domain-expert`, score to `aide-research-scorer`, audit to `aide-research-auditor`.

Fill the brain with research the rest of the pipeline can trust. Every research note is captured with focused questions, gathered with a citation on every factual claim, then scored against the brain's research rubric by an agent that has no web access, so it can only grade what is actually on file. The score tells every later reader, human or agent, how far to trust the note.

Run this phase only when the module needs domain knowledge the team and the brain do not already have.

## What the brain holds

If you don't already know how to use the brain, call `aide_brain` and read how. You may use every brain tool available to you; the brain is the MCP server keyed `brain`. Then read the research index in the brain (`research/research.md`): it says where research notes are filed and links the two notes every step reads:

- **The research rubric**: eight weighted dimensions, each scored 1–10, giving a confidence from 1.0 to 10.0 and a tier: **trusted** from 7.5, **usable** from 5.0, **draft** below that.
- **The research note template**: the frontmatter every research note carries (`status`, `domain`, `freshness_days`, the `scores` block, `tier`, `consumed_by`) and its sections: Questions, Findings, Counterpoints, Sources, Confidence Rationale, Related.

If the brain has no rubric or template, stop and tell the user: the brain config needs its research seeds (`aide-brain config`).

Research notes are filed by **domain**, not by project (`research/<domain>/<YYYY-MM-DD>-<topic>`), so any project can reuse them. A note's `status` is its position in this phase: `draft` → `gathering` → `gathered` → `scoring` → `scored`.

## Checklist

### 1. Confirm research is needed

- [ ] If the user or the brain already holds the knowledge, stop and go on to the next routed phase.
- [ ] Search the brain for existing notes on the topic. A `scored` note within its freshness window that answers the questions is enough: use it. A `scored` note past its window goes to **Audit** below, not to a new capture.

### 2. Capture (the orchestrator, no web)

The interview needs the conversation, so the orchestrator runs it and never delegates it.

- [ ] Ask at most three questions, skipping any the request already answers:
  1. **Domain**: which existing domain folder, or a new kebab-case name. Prefer an existing domain that overlaps.
  2. **Questions**: the 1–3 specific questions the note must answer. A bare topic becomes one question: "What does the current evidence say about <topic>?"
  3. **Freshness window**: days before the note counts as stale. Default 365; pricing and competitive data 90–180; methodology and theory 730 or more.
- [ ] Write the draft note from the template: `status: draft`, an empty `scores` block, no `tier`, `consumed_by` empty. Its `created` and `updated`, and every later `updated` this phase sets, come from the clock (run `date`), never from the conversation. Questions filled; Findings, Counterpoints, Sources and Confidence Rationale left as the template's placeholders. Make the path unique with `-2`, `-3` on the title part.
- [ ] Link it from its domain hub, creating the hub (and its line in the research index) when the domain is new, as the research index describes.
- [ ] Show the user the note's path and questions, and **ask before gathering**: gathering searches the web and costs money. Never advance on your own.

### 3. Gather (`aide-domain-expert`)

- [ ] Set the note's `status: gathering` and `updated` (the lock), then delegate to `aide-domain-expert` with the note's path. Every research delegation names the note's path and the research index's path; a subagent starts without your context. One note per agent, one at a time; ask before gathering more than three notes in a row.
- [ ] The agent fills Findings, Counterpoints and Sources, cites every factual claim, labels every source, and sets `status: gathered`. Relay its return.
- [ ] If it fails, leave the lock and ask the user whether to retry.

### 4. Score (`aide-research-scorer`)

Score right after gather; it needs no approval.

- [ ] Set `status: scoring` and `updated`, then delegate to `aide-research-scorer` with the note's path. The scorer has no web access by design: never give it a "quick check", never add web tools to its delegation.
- [ ] It writes the Confidence Rationale, every score, the confidence, the tier and `status: scored`. Relay the confidence, tier, strongest and weakest dimension, and any uncited claims.
- [ ] A **draft** tier means the note is not fit to ground a decision. Tell the user and offer another gather pass on its weakest dimensions before the pipeline relies on it.

### 5. Audit (`aide-research-auditor`), on request or when a note is stale

A note is stale when `now − updated > freshness_days`. Audit runs when the user asks, or when a later phase is about to rely on a stale note.

- [ ] Delegate to `aide-research-auditor`, one note at a time. It fetches every source, calls each live, changed or gone, names the claims at risk, and returns a verdict (FRESH, DRIFT or DEAD) with a recommendation. It never rewrites evidence and never re-scores.
- [ ] Relay the verdict and ask the user what to do with each note:
  - **Re-gather**: gather, then score again, without a further pause.
  - **Downgrade**: lower the tier one step, lower the confidence by 1.0, and add a dated audit line to Counterpoints.
  - **Refresh**: set `updated` to now (the auditor already did this when every source was live).
  - **Archive**: set `status: draft` and keep the file.
  - **Skip**.

### 6. Stale locks

- [ ] A note left in `gathering` or `scoring` for more than four hours is a stale lock from a run that crashed. Ask the user whether to retry it or roll it back to the previous status; never resume it silently.

### 7. Hand off

- [ ] Report each note: path, tier, confidence, and what it answers.
- [ ] Go on to the phase the orchestrator routed: `aide-synthesize` when the feature is a pipeline (the strategist reads the research alongside the pipeline description), otherwise `aide-plan`. The phases that read research note each note's tier: a **usable** note is cited with its weak dimensions named, a **draft** note is not relied on.

## Rules

- **Sequential.** One note per agent, one agent at a time.
- **Pause twice only:** after capture, before the paid gather; and after an audit, for the user's choice. Never after gather or score.
- **No research in conversation.** When the user wants to talk through an existing note, read it and cite its footnotes, but change nothing and search nothing; route any decision ("gather it again", "audit it") back through this checklist.
- **The scorer's missing web access is the safeguard.** It can only grade sources the gatherer filed. A claim with no source scores low; that is the signal working.
</content>
</invoke>
