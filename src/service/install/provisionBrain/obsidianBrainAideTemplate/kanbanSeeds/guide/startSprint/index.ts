/**
 * Seed text for the Start Sprint guide at `kanban/guide/start-sprint.md`,
 * carried by the template's `kanban-start-sprint` contract section.
 *
 * Obsidian-specific by design: wiki links and the `mcp__brain__*` tools.
 * Starting a sprint sets its `status` to `active` and its Backlog tasks'
 * `status` to `todo`; no file moves, and other active sprints are untouched.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - tasks
  - workflow
---
# Start Sprint

Part of [[kanban/kanban|Kanban]]. Read it first: its project, folder, task, sprint and brain tool rules apply to every step below.

Make a planned sprint active and set its Backlog tasks to Todo. Other active sprints stay as they are: any number may run at once.

## Step 1 — Determine the project and the sprint

Get the project tag (see Project in [[kanban/kanban|Kanban]]). Then name the sprint to start: the one the user named, or else the next planned sprint (by \`start\`, then name). With no planned sprint, tell the user and offer [[kanban/guide/plan-sprint|Plan Sprint]].

## Step 2 — Check the sprint's status

Read \`kanban/<project>/sprints/<name>.md\`.

- \`planned\`: go on.
- \`active\`: this is a rerun. Skip Step 4 and set any of its tasks still in Backlog to Todo.
- \`closed\` or \`archived\`: a sprint cannot start again. Tell the user and stop.

Name any other active sprints to the user, so they know what is already running; they do not block the start.

## Step 3 — Propose the start

List \`kanban/<project>/tasks/\` and collect every task whose \`sprint\` is this sprint and whose \`status\` is \`backlog\`. Show the sprint's name, goal and dates and every task that goes to Todo, with its epic. Name the sprint's tasks already past Backlog too; they keep their status. Get a clear yes.

## Step 4 — Mark the sprint active

Set \`status: active\` in the sprint note. Do this first, before any task changes.

## Step 5 — Set its tasks to Todo

Set \`status: todo\` and update \`updated\` on every task collected in Step 3.

## Step 6 — Confirm

Tell the user the sprint is active, with its dates, and how many tasks went to Todo.
`;
