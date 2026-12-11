/**
 * Seed text for the Manage guide at `kanban/guide/manage.md`, carried by the
 * template's `kanban-manage` contract section.
 *
 * Obsidian-specific by design: wiki links and the `mcp__brain__*` tools.
 * The project's tasks are listed by status, with the backlog grouped by
 * sprint, and the index's cleanup rules are checked and offered to the user.
 * Every change edits frontmatter; no task file moves.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - tasks
  - workflow
---
# Manage

Part of [[kanban/kanban|Kanban]]. Read it first: its project, folder, task, sprint, cleanup and brain tool rules apply to every step below.

View the project's tasks by status and sprint, apply the cleanup rules, and change tasks.

## Step 1 — Determine the project

Get the project tag (see Project in [[kanban/kanban|Kanban]]).

## Step 2 — List the tasks

List \`kanban/<project>/sprints/\` (none yet if the folder is missing) and read each sprint note's frontmatter. Then list \`kanban/<project>/tasks/\` and, for each task, read its frontmatter (\`status\`, \`priority\`, \`type\`, \`project\`, \`sprint\`, \`epic\`, \`created\`, \`updated\`) and its \`# <Title>\` line. Group and order them as Listing Tasks in [[kanban/kanban|Kanban]] says. If the user asked about one sprint, keep only its tasks.

## Step 3 — Check the cleanup rules

Check every task against the Cleanup Rules in [[kanban/kanban|Kanban]]: long titles, stale In Review tasks and wrong or missing \`project\` fields. Note any file that breaks the format. Collect what you find; change nothing yet.

## Step 4 — Present tasks and findings

Show the user the sprints, then the tasks by status, then the cleanup findings, in a compact format:

\`\`\`
Sprints
  first-release (active, 1 Dec – 12 Dec): Customers can start using the product
  better-search (planned, 15 Dec – 26 Dec): People find what they search for

Backlog — first-release
  fix-login-bug — p1 bug: Fix login bug on mobile

Backlog — better-search
  add-search-filter — p2: Add a search filter

Backlog — unassigned
  add-email-validation — p2: Add email validation

Todo
  redesign-header — p2: Redesign the header (first-release)

In Progress
  update-api — p1: Update the API endpoints (first-release)
  fix-build-cache — p2: Fix the build cache (no sprint)

In Review
  update-docs — p3: Update the docs (first-release, in review 21 days)

Done: 4 tasks

Cleanup
  update-docs has been in In Review for 21 days — complete it to Done?
\`\`\`

If the project has no tasks, tell the user and stop.

Then ask: "Which tasks do you want to change, and which cleanup items should I apply?"

Accept natural answers such as:

- "move fix-login-bug to Todo"
- "move update-docs to Done"
- "put redesign-header back in the backlog for better-search"

Valid statuses: \`Backlog\`, \`Todo\`, \`In Progress\`, \`In Review\`, \`Done\` and \`Archived\`.

Every change needs a yes. The approval names the task, its status and target, its sprint (unchanged, or the one it joins or leaves) and its epic. A status change never changes the sprint unless the user names one.

## Step 5 — Apply what the user approved

For each approved change:

- **Change a status:** set \`status\` and \`updated\` in one frontmatter update.
- **Change a sprint:** set or remove \`sprint\` and update \`updated\`, in the same update as any status change.
- **Fix a title or a project field:** apply the fix as the Cleanup Rules in [[kanban/kanban|Kanban]] say, and update \`updated\`.
- **Sprint changes:** start, close or archive a sprint through [[kanban/guide/start-sprint|Start Sprint]] or [[kanban/guide/close-sprint|Close Sprint]].

No task file moves, except to another project's \`tasks/\` for a \`project-field\` fix. Never change \`created\`.

## Step 6 — Confirm

Tell the user what changed, one line per task. Ask whether they want to change anything else. If yes, return to Step 4. If no, stop.
`;
