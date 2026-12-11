/**
 * Seed text for the Close Sprint guide at `kanban/guide/close-sprint.md`,
 * carried by the template's `kanban-close-sprint` contract section.
 *
 * Obsidian-specific by design: wiki links and the `mcp__brain__*` tools.
 * Closing an active sprint archives its Done tasks, sends its unfinished
 * tasks to a sprint the user names or none (their status unchanged) and sets
 * `status: closed` with `closedAt`; archiving a closed or never-run planned
 * sprint sets `status: archived` with `archivedAt`. No file moves and no
 * sprint is deleted.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - tasks
  - workflow
---
# Close Sprint

Part of [[kanban/kanban|Kanban]]. Read it first: its project, folder, task, sprint and brain tool rules apply to every step below.

Close an active sprint: its Done tasks are archived, its unfinished tasks go to a sprint the user names or to none, keeping their status, and the sprint is marked closed. Or archive a sprint: a closed one, or a planned one that never ran. A sprint is never deleted.

## Step 1 — Determine the project and the sprint

Get the project tag (see Project in [[kanban/kanban|Kanban]]). List \`kanban/<project>/sprints/\` (none yet if the folder is missing) and read each note's frontmatter.

- **Closing:** the sprint the user named, which must be \`active\`. When the user named none, take the only active sprint; with several, name them and ask which one; with none, tell the user there is no sprint to close and stop.
- **Archiving:** the sprint the user named, which must be \`closed\` or \`planned\`. Go to Archive a sprint at the end of this guide.

## Step 2 — Ask where unfinished tasks go

List \`kanban/<project>/tasks/\` and collect this sprint's tasks: those whose \`sprint\` is its name. The unfinished ones have \`status\` \`backlog\`, \`todo\`, \`in-progress\` or \`in-review\`. If there are none, do not ask. Otherwise ask once, for all of them, and never choose for the user, which sprint they go to:

- **A planned or active sprint:** every such sprint, by name and dates.
- **A new sprint:** ask for its name, goal, start date and end date. It takes the naming rule and fields of [[kanban/guide/plan-sprint|Plan Sprint]].
- **No sprint.**

Their status does not change: a task In Progress stays In Progress.

## Step 3 — Propose the close

Show every unfinished task with its status, the sprint it joins (or none) and its epic, and every Done task going to Archived, with its epic. For a new sprint, show its name, goal and dates too, so one yes covers creating it. Get a clear yes.

## Step 4 — Hand on the unfinished tasks

When a new sprint was chosen, write its note first, as [[kanban/guide/plan-sprint|Plan Sprint]] does, with \`status: planned\`. Then on every unfinished task of this sprint, set \`sprint\` to the sprint named in Step 2, or remove it for no sprint, and update \`updated\`.

## Step 5 — Archive the Done tasks

On every task of this sprint whose \`status\` is \`done\`, set \`status: archived\` and update \`updated\`. Its \`sprint\` and \`epic\` stay as they are.

## Step 6 — Mark the sprint closed

Set \`status: closed\` and \`closedAt\` to the current datetime (\`YYYY-MM-DDTHH:MM:SS\`) in the sprint note, in one frontmatter update. Do this last. A rerun while the sprint is still \`active\` finishes whatever changes remain. After a close cut off once the new sprint's note was written, the rerun offers that sprint among the planned ones.

## Step 7 — Confirm

Tell the user the sprint is closed: how many unfinished tasks went on (and to which sprint) and how many were archived. A closed sprint is still shown; offer to archive it once it no longer needs to be seen.

## Archive a sprint

- A \`closed\` sprint: its tasks are already handed on and archived. Propose archiving it, naming the sprint and its \`closedAt\`.
- A \`planned\` sprint that never ran: collect its tasks as in Step 2 and ask once where they go, as Step 2 does. Propose the archive with every task's status, the sprint it joins (or none) and its epic.
- An \`active\` sprint cannot be archived: close it first. An \`archived\` one already is.

Get a clear yes. For a planned sprint, hand on its tasks first, as Step 4 does. Then set \`status: archived\` and \`archivedAt\` to the current datetime in the sprint note, in one frontmatter update. Never clear \`closedAt\`. Tell the user the sprint is archived and hidden from listings unless asked for.
`;
