/**
 * Seed text for the Complete guide at `kanban/guide/complete.md`, carried by
 * the template's `kanban-complete` contract section.
 *
 * Obsidian-specific by design: wiki links and the `mcp__brain__*` tools.
 * Completing a task sets its `status` to `in-review`, or `done`; the file
 * never moves and the task keeps its sprint.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - tasks
  - workflow
---
# Complete

Part of [[kanban/kanban|Kanban]]. Read it first: its project, folder, task, sprint and brain tool rules apply to every step below.

Set the current session's task to In Review (the default) or to Done (when the user passes \`--done\` or asks for Done). The task keeps its sprint, or none.

## Step 1 — Parse flags

Check whether \`--done\` was passed.

- No flag (default): the target status is **In Review** (\`in-review\`).
- \`--done\`: the target status is **Done** (\`done\`).

## Step 2 — Identify the task from session context

Look back through the current conversation for the task that was worked on this session. Signals: a task picked through Work, a task set to In Progress through Manage, or a task file read or referenced during the session.

If no task was worked on this session, tell the user there is nothing to complete and stop.

## Step 3 — Determine the project

Get the project tag (see Project in [[kanban/kanban|Kanban]]).

## Step 4 — Find the task

Read \`kanban/<project>/tasks/<slug>.md\`. If it is not found, tell the user and stop. A task whose \`status\` is \`done\` or \`archived\` is already finished: tell the user and stop.

Propose the complete first. The approval names the task, its status, its target (In Review unless the user asked for Done), its sprint (unchanged) and its epic. Get a clear yes.

## Step 5 — Set the status

Set \`status\` to \`in-review\` (or \`done\` with \`--done\`) and \`updated\` to the current datetime (\`YYYY-MM-DDTHH:MM:SS\`), in one frontmatter update. The file stays where it is.

## Step 6 — Confirm

Tell the user the task was set to In Review (or to Done if \`--done\` was used).
`;
