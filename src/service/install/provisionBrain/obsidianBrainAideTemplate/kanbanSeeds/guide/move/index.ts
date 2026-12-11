/**
 * Seed text for the Move guide at `kanban/guide/move.md`, carried by the
 * template's `kanban-move` contract section.
 *
 * Obsidian-specific by design: wiki links and the `mcp__brain__*` tools.
 * Moving a task sets its `status` field; the file never moves, and the task's
 * sprint changes only when the user names one.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - tasks
  - workflow
---
# Move

Part of [[kanban/kanban|Kanban]]. Read it first: its project, folder, task, sprint and brain tool rules apply to every step below.

Set the current session's task to a named status. The task is inferred from the session. The user provides the target inline (for example "move to todo", "move to in review", "move to the backlog").

## Step 1 — Parse the target

Extract the target from the request. Match it against the valid statuses (case-insensitive):

- \`Backlog\` (\`backlog\`)
- \`Todo\` (\`todo\`)
- \`In Progress\` (\`in-progress\`)
- \`In Review\` (\`in-review\`)
- \`Done\` (\`done\`)
- \`Archived\` (\`archived\`)

If no target is found in the message, ask: "Which status?" If the user also names a sprint to join or leave, take it.

## Step 2 — Identify the task from session context

Look back through the current conversation for the task being worked on this session. Signals, in priority order:

1. A task picked through Work and set to In Progress.
2. A task changed through Manage during this session.
3. A task file read or referenced during the session.

If no task can be identified, tell the user and stop.

## Step 3 — Determine the project

Get the project tag (see Project in [[kanban/kanban|Kanban]]).

## Step 4 — Find the task

Read \`kanban/<project>/tasks/<slug>.md\`. If it is not found, tell the user and stop. If its \`status\` is already the target and no sprint change was asked, tell the user and stop.

## Step 5 — Propose the move

Propose every move first. The approval names the task, its status and the target, its sprint (unchanged, or the one it joins or leaves when the user named one) and its epic. Get a clear yes. A move never changes the task's sprint on its own.

## Step 6 — Set the status

Set the task's \`status\` to the target and its \`updated\` field to the current datetime (\`YYYY-MM-DDTHH:MM:SS\`), in one frontmatter update. When the user named a sprint change, set or remove \`sprint\` in the same update. The file stays where it is.

## Step 7 — Confirm

Tell the user: "\`<slug>\` moved to <Target>." Add the sprint it joined or left when it changed.
`;
