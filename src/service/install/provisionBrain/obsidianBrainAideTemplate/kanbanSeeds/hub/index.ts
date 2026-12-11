/**
 * Seed text for the kanban index at `kanban/kanban.md`, carried by the
 * template's `kanban-index` contract section.
 *
 * Obsidian-specific by design: wiki links, the `Related:` line, the
 * `mcp__brain__*` tool table. The board follows brain-md's board contract
 * (`@aidemd-mcp/brain-md-contract` 0.2.0): one folder per project holding
 * `tasks/`, `sprints/` and `epics/`, a task's state in its `status` field, so
 * no change of state moves a file and there is no board file to read or
 * rewrite. It holds only the rules shared by every operation (Projects and
 * Folders, Tasks, Sprints, Epics, Roadmap, Project, Listing Tasks, Cleanup
 * Rules, Reaching the Tasks) plus an Operations list linking the eleven
 * per-operation guides under `kanban/guide/`.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - tasks
  - workflow
  - hub
---
# Kanban

How to work the project's kanban tasks: create, work, manage, move, complete, stash and review a task, plan, rename, start, close and archive a sprint, and create or edit an epic. Read this page first: Projects and Folders, Tasks, Sprints, Epics, Roadmap, Project, Listing Tasks, Cleanup Rules and Reaching the Tasks apply to every operation. Then read only the guide for the operation the user asked for, listed under Operations, and follow it step by step without skipping a gate.

Operations take their inputs from the user's request (a title, a priority, a task slug, a status, a sprint name, or a flag such as \`--sprint\` or \`--done\`). A flag may also be stated in words.

## Operations

- [[kanban/guide/create|Create]] — create a new task, in Backlog unless another status is named.
- [[kanban/guide/work|Work]] — pick the next task, plan it, implement it, test it and review it, behind approval gates.
- [[kanban/guide/manage|Manage]] — view the project's tasks by status and sprint, apply the cleanup rules, and change tasks.
- [[kanban/guide/move|Move]] — set the current session's task to a named status.
- [[kanban/guide/complete|Complete]] — set the current session's task to In Review, or to Done with \`--done\`.
- [[kanban/guide/stash|Stash]] — save the session's context into the current task.
- [[kanban/guide/review|Review]] — review the current task's changes and, when asked, run the fix cycle.
- [[kanban/guide/plan-sprint|Plan Sprint]] — create or change a planned sprint and choose its tasks, or rename any sprint.
- [[kanban/guide/start-sprint|Start Sprint]] — make a planned sprint active and set its Backlog tasks to Todo.
- [[kanban/guide/close-sprint|Close Sprint]] — close an active sprint: its Done tasks are archived and its unfinished tasks go to a sprint you name or none; or archive a closed sprint, or a planned one that never ran.
- [[kanban/guide/epic|Epic]] — create or edit an epic, choose its tasks, or mark it done.

## Projects and Folders

- There is no board file and no board folder. The board is a view of the project's tasks by \`status\` and \`sprint\`.
- Each project has its own folder, \`kanban/<project>/\`, named by the project tag. It holds exactly three folders and nothing else:
  - \`tasks/\`: one note per task, \`<slug>.md\`, whatever its status;
  - \`sprints/\`: one note per sprint, \`<name>.md\` (see Sprints);
  - \`epics/\`: one note per epic, \`<slug>.md\` (see Epics).
- Each folder holds only its own kind of note, directly inside it. Never write a note anywhere else under \`kanban/<project>/\`, and never write a note that lists tasks.
- A project folder may lack any of the three folders: a missing one means none yet. Treat it as empty without listing it, and create it with the first note written there.
- **A task's state is its \`status\` field, never its folder.** Changing a task's state edits its \`status\` and \`updated\` fields and never moves the file. Task notes move only when a project is renamed.
- To see a project's tasks, follow Listing Tasks.
- **Approvals name what each task becomes.** Every create, move, complete, plan, start, close and epic change names, for each task it touches, its status, its sprint and its epic, before and after; a close that creates a sprint also names that sprint's name, goal and dates.

## Tasks

- Each task is one markdown file at \`kanban/<project>/tasks/<slug>.md\`.
- The slug is the file name without \`.md\`: the title in lower case, spaces and special characters replaced with hyphens, leading and trailing hyphens stripped, at most 60 characters, unique within the project whatever the task's status.
- **Never cut a slug off at the limit.** When the title's slug would run past 60 characters, write a shorter phrase that still says what the task is and ends on a whole word, so whoever picks the task up can read it. "Track playbook conformance per module and suggest where to check" becomes \`track-playbook-conformance-per-module\`, not \`track-playbook-conformance-per-module-and-suggest-where-to-c\`. The title keeps its full wording; only the slug is shortened.
- Every multi-word frontmatter key is camelCase. Frontmatter:
  - \`status\`: required, one of \`backlog\`, \`todo\`, \`in-progress\`, \`in-review\`, \`done\` or \`archived\` (shown as Backlog, Todo, In Progress, In Review, Done and Archived);
  - \`project\`: the project tag, matching the project folder;
  - \`priority\`: \`p0\`, \`p1\`, \`p2\` or \`p3\`;
  - \`type\`: optional, one lower-case word for the kind of work (\`bug\`, \`deploy\`, \`hardening\`, \`housekeeping\` and so on);
  - \`created\` and \`updated\`: both required, \`YYYY-MM-DDTHH:MM:SS\`;
  - \`sessions\`: optional, a list of datetimes, one appended each time a work session starts on the task;
  - \`sprint\`: optional, the name of the sprint the task belongs to;
  - \`epic\`: optional, the slug of the epic the task belongs to;
  - \`blockedBy\`: optional, a list of the slugs of tasks that must be done first;
  - \`related\`: optional, a list of the slugs of related tasks;
  - \`target\`: optional, \`YYYY-MM-DD\`, set only when the task has a real deadline.
- \`blocks\` is never written. A task blocks every task whose \`blockedBy\` names it. \`blockedBy\` and \`related\` name tasks of the same project. A task has no field for its order.
- **A task's status is independent of its sprint.** Any status goes with any sprint or none: a task can be In Progress without belonging to a sprint, and nothing forces work into a sprint it doesn't belong to.
- Body: \`# <Title>\`, a blank line, then a \`Related: [[projects/<project-note>|<display-name>]]\` line linking the project's note under \`projects/\`, then the description if there is one. The \`Related:\` line may add further links to related tasks by their full path without \`.md\`, separated by \` · \` (for example \`Related: [[projects/my-app|My App]] · [[kanban/myproject/tasks/add-email-validation]]\`). The project note name is not always the project tag (tag \`myproject\` links \`[[projects/my-app|My App]]\`), so look the note up under \`projects/\` rather than deriving it from the tag.
- A task's title is its \`# \` heading, the body's first line.
- Titles are short: at most about 100 characters. The detail goes in the description, not the title.
- Later sections (Stash, Review, Revisions and so on) are appended to the task under \`## \` headings, each entry under a dated \`### YYYY-MM-DD HH:MM\` heading, and never overwrite earlier entries.
- Priorities: \`p0\` is critical or blocking, \`p1\` is high (do soon), \`p2\` is low (nice to have), \`p3\` is lowest (cleanup, someday). A task with no priority is treated as \`p2\`. The priority is also called the severity.
- Any operation that changes a task updates its \`updated\` field to the current datetime. \`created\` is never changed.

## Sprints

- A sprint is one note, \`kanban/<project>/sprints/<name>.md\`. Frontmatter: \`goal\`, \`start\` and \`end\` (both \`YYYY-MM-DD\`, set per sprint), \`status\`: \`planned\`, \`active\`, \`closed\` or \`archived\`, and the stamps \`closedAt\` and \`archivedAt\` (\`YYYY-MM-DDTHH:MM:SS\`) set by the moves below. Body: \`# <name>\` and nothing else.
- The name is one lower-case segment of letters, digits and hyphens that says what the sprint is for, for example \`first-release\`. It fits the group's goal, not one of its tasks. It is never a date or a running number: the note already records the dates. The user chooses the name; ask for it, and base any suggestion on the sprint's goal. Planned sprints are ordered by \`start\`, then by name.
  - Good names, each with its goal and the related tasks it combines:
    - Customers can start using the product: \`first-release\` (sign-up, billing, help pages, live deployment)
    - Customers manage their account without support: \`self-service-accounts\` (password reset, change email, two-step login, delete account)
    - Buying takes fewer steps: \`quicker-checkout\` (one-page checkout, guest checkout, saved cards, address lookup)
    - A company can work from one account: \`team-accounts\` (invites, roles, shared billing, member list)
    - People find what they search for: \`better-search\` (typo handling, filters, result order, helpful empty results)
    - Every page works on a phone: \`mobile-ready\` (menu, forms, tables, touch targets)
    - The team can recover from an outage: \`outage-recovery\` (backups, alerts, restore drill, status page)
    - New users reach their first result unaided: \`new-user-onboarding\` (welcome tour, sample data, setup checklist, follow-up emails)
  - Names to avoid:
    - \`password-reset\` and \`one-page-checkout\`: each is one task, not a sprint.
    - \`2026-12-s1\` and \`december\`: they repeat the dates.
    - \`sprint-4\`: a number says nothing about the work.
    - \`p1-tasks\`: it groups by priority, not a goal.
    - \`misc-fixes\` and \`cleanup\`: no single result, so anything fits.
    - \`login-and-billing\`: two goals joined by "and", so two sprints.
- **Sprint lifecycle.** A sprint's status moves only by these four moves, each setting the stamp named, to the time of the move:

  | From | To | Stamp set |
  | ---- | -- | --------- |
  | \`planned\` | \`active\` | none |
  | \`active\` | \`closed\` | \`closedAt\` |
  | \`closed\` | \`archived\` | \`archivedAt\` |
  | \`planned\` | \`archived\` | \`archivedAt\` |

  Every other move is refused. A stamp is never cleared, and a sprint is never deleted or moved. A closed sprint is still shown; an archived one is hidden unless asked for. A planned sprint that never ran, because its work was done elsewhere or dropped, goes straight to archived.
- Any number of sprints may be \`active\` at once.
- To find the sprints, list \`kanban/<project>/sprints/\` (none yet if the folder is missing) and read each note's \`status\`.
- A task belongs to a sprint through its own \`sprint\` field, never through anything in the sprint note. A sprint's tasks are worked by priority.
- A sprint's name is its note's file name. A task naming a sprint that has no note is usually what a rename cut off halfway leaves behind: say so, and offer to finish it as Rename a sprint in [[kanban/guide/plan-sprint|Plan Sprint]] says.

**Grouping tasks.** A sprint's goal decides which tasks belong to it:

1. **A sprint combines related tasks.** Several tasks together reach its goal. If one task reaches it alone, that goal is just the task: put it in a sprint with related tasks, or split it if it is too big.
2. **One goal per sprint.** The goal is one sentence naming one result. If it needs "and" to join unrelated results, split the sprint.
3. **A task belongs only if the goal isn't met without it,** or if it changes the same part and is cheaper to do together. Priority alone isn't a reason.
4. **Keep dependencies in order.** A blocker goes in the same sprint or an earlier one.
5. **Epics group long-running work.** A large feature is an epic split across several sprints.
6. **Leave the rest out of any sprint.** Parked, undecided or externally blocked tasks wait unassigned, and no sprint is filled just to use the time. Work that belongs to no sprint is still worked: its task simply names none.
7. **The agent proposes groups** with one reason per task. The user chooses, and the agent names any task that doesn't fit.

## Epics

- An epic is one note, \`kanban/<project>/epics/<slug>.md\`, its slug made like a task's. Frontmatter: \`title\`, \`goal\`, optional \`target\` (\`YYYY-MM-DD\`), and \`status\`: \`open\` or \`done\`. Body: \`# <title>\` and nothing else.
- A task belongs to an epic through its own \`epic\` field. Done and archived tasks still count in their epic.
- No done count is written anywhere. Whoever shows an epic counts its tasks.

## Roadmap

The roadmap is not a note and nothing writes it. Whoever shows it works it out each time: epics by their earliest sprint, sprints by \`start\`, a sprint's tasks by priority, and every date from a sprint note. Planning a task is setting its \`sprint\`; re-planning is changing a sprint's dates.

**One home per fact.** A task's state comes from its \`status\`, its sprint and epic from its own fields, and a sprint's or epic's goal, dates and status from its own note. No note lists tasks.

## Project

Every operation works inside one project's folder.

If the project tag is not already known in this session, ask the user which project the work is for and use the answer. Never guess it. Once known, reuse it for the rest of the session and pass it explicitly to every agent that needs it.

## Listing Tasks

- List \`kanban/<project>/tasks/\` and read each task's frontmatter and \`# \` title; list \`kanban/<project>/sprints/\` and read each sprint's frontmatter.
- Open tasks are those whose \`status\` is \`backlog\`, \`todo\`, \`in-progress\` or \`in-review\`.
- A listing shows each task once, in this order:
  - **Backlog**, in groups: one per active sprint (by \`start\`, then name), then one per planned sprint (the same order), then one per other sprint name (closed and archived sprints, and names with no sprint note) by name, then the unassigned rest. Each group is sorted by newest \`created\`, and empty groups are left out.
  - **Todo**, **In Progress** and **In Review**: every task of that status, whatever its sprint, each sorted by priority, then newest \`updated\`, with its sprint named.
  - **Done**: a count, unless the user asks for the tasks.
  - **Archived**: left out unless the user asks for them, newest \`updated\` first.
- A listing for one sprint keeps only the tasks whose \`sprint\` is that sprint, whatever their status, in the same order.
- Sprints are listed active first, then planned (each by \`start\`, then name), then closed by newest \`closedAt\`; archived sprints only when asked, by newest \`archivedAt\`.

## Cleanup Rules

Manage checks these over every task, whatever its status, and reports what it finds. Each one only flags or offers; nothing changes without the user's approval.

- **Long title.** Short name \`long-title\`. A title longer than about 100 characters: offer a shorter title and move the rest into the description. The fix rewrites the \`# \` heading and puts the removed detail at the top of the description.
- **Stale In Review.** Short name \`stale-review\`. A task with \`status: in-review\` whose \`updated\` is more than 14 days old: offer to complete it to Done.
- **Wrong or missing project.** Short name \`project-field\`. A task whose \`project\` field is missing or does not match the project folder it sits in: offer to fix the field or move the task. The fix sets the field to the folder's project or moves the task to the \`tasks/\` folder of the project its field names, as the user chose.

Every fix updates the task's \`updated\` field.

A note that breaks the format (a task outside \`tasks/\`, a missing \`status\`, a sprint whose stamps don't match its status, any other file in the project folder) is unreadable to every tool that shows the board. Name it to the user with what is wrong and offer to fix it; never skip it silently.

## Reaching the Tasks

Read and write tasks only with the brain read and write tools available in this session. Never assume a storage backend, and never bypass those tools: no native file reads or writes, no shell listing, no direct editing of files on disk.

In this brain the tools are the \`brain\` MCP server's \`mcp__brain__*\` tools. Every operation needs only these capabilities from them:

| Capability | Brain tool | Used for |
| ---------- | ---------- | -------- |
| list a folder | \`mcp__brain__list_directory\` | a project's \`tasks/\`, \`sprints/\` and \`epics/\`, the projects under \`kanban/\` |
| read a file by its brain-relative path | \`mcp__brain__read_note\` (or \`mcp__brain__read_multiple_notes\`) | a task, a sprint or epic note |
| read and update frontmatter | \`mcp__brain__get_frontmatter\`, \`mcp__brain__update_frontmatter\` | a task's \`status\`, priority, \`updated\`, \`sessions\`, \`sprint\`, \`epic\`; a sprint's \`status\` and stamps; an epic's \`status\` |
| write a file (overwrite) | \`mcp__brain__write_note\` (mode \`overwrite\`) | creating or rewriting a task, sprint or epic note |
| append to a file | \`mcp__brain__write_note\` (mode \`append\`) or \`mcp__brain__patch_note\` | adding a Stash, Review or Revisions entry to a task |
| move a file | \`mcp__brain__move_note\` | renaming a sprint note, moving a task to another project |
| search | \`mcp__brain__search_notes\` | domain context, the project note under \`projects/\` |

After a change, confirm it landed: read again every note it changed.

All paths are brain-relative. If the brain tools are not available in this session, stop and tell the user. Do not improvise with another route to the files.
`;
