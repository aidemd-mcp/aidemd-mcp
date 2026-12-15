/**
 * Seed text for the research rubric at `research/rubric.md`, carried by the
 * template's `research-rubric` contract section.
 *
 * The eight weighted dimensions `aide-research-scorer` grades a gathered note
 * against, the confidence formula, the trusted, usable and draft tiers, and
 * how a note ages. Backend-neutral by design: other notes are named by their
 * brain-relative path in backticks, never as wiki links, and no brain tool is
 * named; the three research agents are named by their AIDE names.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - research
  - rubric
---
# Research Rubric

Every research note in the brain gets a **confidence score** — a 1.0–10.0 number that tells a future reader (human or agent) how much to trust the claims in the note. Low confidence doesn't mean "throw it away" — it means "cite with caveats" or "refresh before acting."

The rubric scores the **note's quality**, not the subject's merit. A note about a terrible product can earn a 9.5 confidence if the research itself is airtight.

## Why This Exists

Research notes are how agents ground their reasoning. When a later pipeline phase (the strategist or the architect) reads a note such as \`research/<domain>/2026-04-24-<topic>.md\`, it treats the note's claims as fact — hallucinations filed here propagate downstream.

The rubric makes hallucination **structurally visible**:
- Uncited claims tank the *Evidence-to-Claim Ratio* dimension
- Single-source claims tank *Source Diversity* and *Corroboration*
- Old sources tank *Recency*

A weak confidence score is a signal to the reader. A scorer with no web access (the \`aide-research-scorer\` agent) cannot hide behind invented sources — it can only grade what's actually in the file.

## Scoring Principles

- **Evidence over vibes.** A dimension's score needs a reason rooted in the note's content. "Feels thorough" is not a rationale.
- **Anchor the scale.** 5 = average, 7+ = strong, 9+ = exceptional, 3- = weak, 1 = deal-breaker. Don't cluster everything at 6–7.
- **Score independently, synthesize later.** Don't let a strong Actionability score pull up a weak Corroboration score.
- **Rationale is the real output.** The number is a handle; the rationale is what a reader reviews to decide whether to trust the claims.

## Dimensions

### 1. Source Quality — 20%

What kind of sources does the note draw from? Primary empirical data is the ceiling; unattributed anecdote is the floor.

- **9–10:** Primary sources dominate — government statistics, academic research, company filings, raw interviews, official pricing pages, first-party product docs. Each major claim ties to a named, reputable source.
- **5–6:** Mix of reputable secondary sources (industry reports, major tech press, established analyst firms) and expert commentary. Some primary data present but not dominant.
- **1–2:** Unattributed claims, Reddit/forum posts without corroboration, AI-generated summaries recycled without checking, or a single weak source carrying the whole note.

### 2. Source Diversity — 10%

How many *independent* sources back the note? Independence matters — five articles all citing the same press release is one source, not five.

- **9–10:** Five or more independent sources across different provenance (primary data + industry report + competitor pages + practitioner interviews, etc.).
- **5–6:** Two to three independent sources with some overlap in origin.
- **1–2:** Single source, or multiple sources that all trace back to one origin (echo chamber).

### 3. Recency — 15%

How current is the data relative to domain volatility? A 3-year-old competitor pricing page is useless; a 3-year-old statistical methodology paper is fine.

- **9–10:** All data is within the note's \`freshness_days\` window (default 365d; some domains shorter). Dated sources confirm currency.
- **5–6:** Mix of current and older data. No source older than 2× the freshness window for the domain.
- **1–2:** Everything is stale relative to domain velocity. Pricing data >2 years old, competitor lists pre-dating the current market structure, statistics from different economic cycles.

### 4. Corroboration — 15%

Do independent sources agree? If sources contradict, does the note surface the contradiction or paper over it?

- **9–10:** Every major claim corroborated across 2+ independent sources. Where sources contradict, the note names the contradiction and takes a defensible position.
- **5–6:** Some claims corroborated; others rest on a single source. Contradictions, if present, are acknowledged but not engaged.
- **1–2:** No corroboration — single-sourced claims throughout. Contradicting evidence either ignored or hidden.

### 5. Evidence-to-Claim Ratio — 15%

What percentage of factual claims in the note have inline citations? Count claims (concrete factual statements) vs citations (\`[^N]\` footnotes or inline links).

- **9–10:** ≥90% of factual claims have inline citations. Where a claim is uncited, it's explicitly framed as interpretation/synthesis by the author.
- **5–6:** ~50% of claims cited. Mix of sourced data points and unsupported assertions.
- **1–2:** ≤20% cited — the note reads as confident assertion with citations sprinkled on top as decoration.

### 6. Counterargument Coverage — 10%

Does the note engage with contradicting evidence or alternative framings, or is it a one-sided confirmation narrative?

- **9–10:** Explicit counterargument section or inline engagement with competing views. Steelmanned alternatives that make the main conclusion harder to reach.
- **5–6:** Counterarguments acknowledged in passing but not engaged. "Some argue X, but..." without showing the work.
- **1–2:** Purely confirming narrative. No counterarguments surfaced. Reader would leave thinking the question is settled when it isn't.

### 7. Specificity — 10%

Are claims quantified, named, and dated — or vague and generic?

- **9–10:** Numbers, named entities, dated events. "38% of surveyed independent retailers ran paid search ads in 2024 (Example Research, Feb 2025)" over "most retailers advertise online."
- **5–6:** Mix of specific and vague. Some claims land; others hand-wave.
- **1–2:** Vague generalizations throughout. "Many," "often," "significantly" without quantification or attribution.

### 8. Actionability — 5%

Does the note support a decision or next step, or is it information for information's sake?

- **9–10:** Clear implications spelled out. "If we're building for this segment, expect X pricing ceiling and Y acquisition CAC." Downstream phases (the strategist, the architect) can pull decisions from the note directly.
- **5–6:** Implicit implications — a careful reader can derive the decision value but the note doesn't help.
- **1–2:** "Here's some interesting info" with no connection to any decision. Trivia-grade.

## Weighted Total

\`\`\`
confidence =
    (source_quality      * 0.20) +
    (source_diversity    * 0.10) +
    (recency             * 0.15) +
    (corroboration       * 0.15) +
    (evidence_ratio      * 0.15) +
    (counter_coverage    * 0.10) +
    (specificity         * 0.10) +
    (actionability       * 0.05)
\`\`\`

Result is a single number between 1.0 and 10.0. Round to one decimal.

## Confidence Tiers

- **≥ 7.5** → **trusted**. Cite confidently in downstream reasoning. Safe for agents to ground decisions on.
- **5.0 – 7.4** → **usable**. Cite with caveats. Note the weak dimensions inline when relying on it.
- **< 5.0** → **draft**. Do not cite externally. Refresh or expand before the note is used as evidence for any decision.

Tiers are heuristics, not gates. A 7.3 confidence with one weak dimension (e.g. low Counterargument Coverage but airtight everywhere else) may still be trustworthy for a decision that doesn't hinge on alternatives. Judgment stays with the reader.

## Freshness and Re-scoring

A note's confidence decays with time even if nothing else changes. When \`now - updated\` exceeds the note's \`freshness_days\`, the \`aide-research-auditor\` agent re-checks every cited source, calls each one live, changed or gone, names the findings at risk and recommends refreshing the baseline, lowering the tier, gathering again or archiving the note. The auditor never re-scores and never edits Findings.

The user chooses. Lowering the tier means one tier down, the confidence down by 1.0 and a dated audit line in Counterpoints.

Re-scoring happens only after a re-gather: \`aide-domain-expert\` gathers the note again, then \`aide-research-scorer\` scores it afresh. The scorer reads this rubric on every run, so a rubric change applies from the next score.

## Related

- \`research/research.md\` — the research index the rubric applies to
- \`research/template.md\` — the note shape the rubric is designed for
`;
