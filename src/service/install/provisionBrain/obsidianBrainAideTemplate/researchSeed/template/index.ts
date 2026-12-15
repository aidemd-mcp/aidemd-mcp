/**
 * Seed text for the research note template at `research/template.md`, carried
 * by the template's `research-template` contract section.
 *
 * The frontmatter and body sections every research note starts from: the
 * questions set at capture, the findings, counterpoints and sources the
 * gatherer files, and the confidence rationale the scorer writes. Backend-neutral
 * by design: other notes are named by their brain-relative path in backticks,
 * never as wiki links, and no brain tool is named; the research agents are named
 * by their AIDE names.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - research
  - template
---
# Research Template

AIDE's research phase writes each new note from this template at \`research/<domain>/YYYY-MM-DD-<topic-slug>.md\`; the orchestrator fills Questions at capture with the user, \`aide-domain-expert\` fills Findings, Counterpoints and Sources, and \`aide-research-scorer\` fills Confidence Rationale, the scores and the tier.

## Frontmatter

Every research note uses this frontmatter:

\`\`\`yaml
---
title: {{Topic in Title Case}}
description: {{one-line description of what the note covers}}
created: 'YYYY-MM-DDTHH:MM:SS'
updated: 'YYYY-MM-DDTHH:MM:SS'
status: draft  # draft | gathering | gathered | scoring | scored
tags: [research, {{domain}}]
domain: {{domain}}          # folder the note lives in, e.g. "local-seo"
freshness_days: 365         # audit re-checks the note when (now - updated) exceeds this
scores:
  source_quality:
  source_diversity:
  recency:
  corroboration:
  evidence_ratio:
  counter_coverage:
  specificity:
  actionability:
  confidence:               # weighted total, 1.0–10.0, computed per rubric
tier:                       # trusted | usable | draft (derived from confidence)
consumed_by: []             # optional: the specs, projects or documents that cite this note
---
\`\`\`

\`scores\` stays empty until the scorer applies the research rubric (\`research/rubric.md\`). \`tier\` is set by the scorer based on the confidence threshold. \`consumed_by\` is optional and helps future audits prioritize — a note feeding three active specs is higher-stakes than an orphan.

\`freshness_days\` defaults to 365. Pricing/competitive notes should shorten to 90–180. Methodology/theory notes can stretch to 730+. \`aide-research-auditor\` re-checks a note's sources once \`now - updated > freshness_days\`; it never re-scores.

## Body Sections

### Questions

*(seeded at capture — 1–3 specific questions this note is trying to answer. Keeps the gatherer focused and the scorer able to tell whether the note actually delivered.)*

- What is X?
- How does Y compare to Z?
- What does the evidence say about W?

### Findings

*(filled by the \`aide-domain-expert\` agent — each factual claim gets an inline citation via \`[^N]\` footnote referencing the Sources section below. No uncited factual claims.)*

- **Claim or data point:** Specific, quantified, dated where possible [^1].
- **Named entity example:** CompetitorA charges $99/mo for the Pro tier [^2].
- **Statistical claim:** 47% of Xs do Y, per Z methodology [^3].

Synthesis paragraphs are allowed but must be marked as interpretation (e.g. "This suggests..." or "Reading across these sources...") so the scorer knows they aren't uncited factual claims.

### Counterpoints

*(filled by \`aide-domain-expert\` — alternative framings, contradicting evidence, or limitations that make the Findings harder to act on. Don't paper over disagreement between sources. \`aide-research-auditor\` appends a dated audit line at the end of this section when a later audit finds sources changed or gone.)*

- **Alternative view:** Source X argues the opposite because... [^4].
- **Methodology caveat:** The Y study only covered Z, so extrapolation to W is shaky.
- **Limit of evidence:** We couldn't find primary data for <sub-question>; the note's claim rests on secondary inference.

If there are no meaningful counterpoints, write \`*No significant counterarguments surfaced during research.*\` — don't invent them, but don't leave the section blank either.

### Sources

*(filled by \`aide-domain-expert\` — every citation marker in Findings/Counterpoints resolves here. Include retrieval date so the scorer can judge recency.)*

[^1]: *Primary — Example Analyst 2025 Industry Report* — https://analyst.example/report — published 2025-11, retrieved YYYY-MM-DD
[^2]: *Primary — CompetitorA pricing page* — https://competitor.example/pricing — retrieved YYYY-MM-DD
[^3]: *Secondary — Example News coverage of an industry survey* — https://news.example/... — published 2026-02, retrieved YYYY-MM-DD
[^4]: *Expert — practitioner blog post* — https://blog.example/... — published 2026-01, retrieved YYYY-MM-DD

Source type labels: \`Primary\` (empirical data, official), \`Secondary\` (reputable reporting on primary), \`Expert\` (named practitioner/analyst commentary), \`Community\` (forum/practitioner discussion with no single author), \`Anecdote\` (single unverified claim).

### Confidence Rationale

*(filled by the \`aide-research-scorer\` agent — one short paragraph per rubric dimension with the score and the reason drawn from the note above.)*

- **Source Quality (X/10):** rationale referencing specific sources in the Sources section
- **Source Diversity (X/10):** count of independent sources + provenance mix
- **Recency (X/10):** age of sources relative to freshness_days
- **Corroboration (X/10):** which claims cross-verified, which single-sourced
- **Evidence-to-Claim Ratio (X/10):** approximate % of factual claims with citations
- **Counterargument Coverage (X/10):** whether Counterpoints section engaged or sidestepped
- **Specificity (X/10):** proportion of quantified/named/dated claims
- **Actionability (X/10):** whether implications for downstream decisions are explicit

**Confidence:** X.X ⇒ **tier** (trusted | usable | draft)

### Related

- \`research/<domain>/<domain>.md\` — the domain hub this note lives under
- Optional: links to sibling notes in the same domain
- Optional: links to the specs or projects that cite this note

## Related

- \`research/research.md\` — the research index
- \`research/rubric.md\` — how Confidence Rationale is scored
`;
