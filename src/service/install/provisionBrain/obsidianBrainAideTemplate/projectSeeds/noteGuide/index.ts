/**
 * Seed text for the project-note guide at `projects/guide/project-note.md`,
 * carried by the template's `project-note` contract section.
 *
 * Obsidian-specific by design: wiki links and the `mcp__brain__*` tool names,
 * like the kanban guides. It tells an agent where a project's note lives, which
 * frontmatter fields it holds (the project's folder per machine id and its
 * place in a system among them), how a new note's body and an update are kept
 * minimal, and how the note's one line is added to the projects index.
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
tags:
  - projects
  - guide
---
# Project Note

Every project has exactly one note in the brain. AIDE writes it when a project is set up, or at the first \`/aide\` boot after the restart, and this guide is what an agent follows to write or update it.

## Where the Note Lives

The note is \`projects/<name>.md\`, \`<name>\` being the project's folder name in kebab case, or the note the user already keeps for the project wherever it is. Find an existing note first: match its \`repo\` against the project's git remote, else this machine's entry in its \`folder\`, searching with \`mcp__brain__search_notes\`. Never create a second note for a project that has one.

## Frontmatter

| Field | Holds |
| ----- | ----- |
| \`title\` | The project's name. |
| \`description\` | One line copied from the project's root intent, the \`description\` of \`.aide/intent.aide\`, or for a system documentation project from \`.aide/system.aide\`. Those files win: a note whose description differs is set to theirs. |
| \`status\` | A short word for where the project stands, such as \`active\`, \`planning\`, \`paused\` or \`past\`. |
| \`tags\` | A list, always including \`project\`. |
| \`stack\` | A list of languages and major frameworks. |
| \`packages\` | A list of what the project publishes, \`[]\` when none. |
| \`url\` | Where it is live. Leave the field out when it is not live. |
| \`repo\` | The repository URL. |
| \`folder\` | A map of machine id to that machine's absolute path of the project folder. |
| \`kanban\` | The project's kanban tag. |
| \`system\` | The project's place in a system (see The System Field). |
| \`created\` | Date and time from the clock, \`YYYY-MM-DDTHH:mm:ss\`. Set once and never changed. |
| \`updated\` | Same format. Set on every change. |

An example, for a made-up project:

\`\`\`yaml
title: Trail Notes
description: A field journal for hikers that works without a signal.
status: active
tags:
  - project
stack:
  - TypeScript
  - React
packages: []
url: https://trailnotes.example
repo: https://github.com/example/trail-notes
folder:
  a1b2c3d4: C:\\Code\\trail-notes
kanban: trail-notes
system:
created: 2026-01-15T09:30:00
updated: 2026-01-15T09:30:00
\`\`\`

Fields the user added themselves (such as \`role\` or \`started\`) are theirs and are never changed, renamed or removed.

## The System Field

- The field left out means nobody has checked yet.
- \`system:\` present with no value means checked, and the project is part of no system.
- \`system:\` with \`name\` (the system's own key) and \`type: root\` means this note is that system's own note. Each system has exactly one. A system documentation project, one whose \`.aide\` folder holds \`system.aide\`, is its system's own note: set \`name\` to the \`key\` in that file and \`type: root\` without asking, unless another note is already that system's root; then ask the user.
- \`type: component\` means the project is one of that system's components. Set it only when the user says the project belongs to one, and the named system must already have its root note.

In every other case ask the user; never guess a system.

## Machine Folders

\`folder\` keys each path by a machine id, so every machine finds its own entry. Write only this machine's entry, with the id AIDE gave you (named in the install's instructions or reported by \`aide_info\` as \`machineId\`). Never change, remove or guess another machine's entry. When this machine's path is not known, ask the user. The id comes only from AIDE. When there is none (\`aide_info\` reports no id yet, or that the id file is unreadable or broken), write no folder entry at all: record the note's other facts if you are writing the note, never make up an id or use any other value as the key (a hostname, a user name, a random string), and never ask the user for one. Tell the user that this machine's folder entry waits for the id, which \`aide_upgrade\` or \`aide_init\` creates.

## Body

A new note's body is only: \`# <title>\`, a one-line pitch, a \`## Related\` list, and the last line \`Part of [[projects/projects|Projects]]\`. The structured facts live only in the frontmatter and are never restated as prose. An existing body is never rewritten.

## Updating a Note

An existing note only gains what it lacks: missing fields, and this machine's \`folder\` entry. \`description\` follows the root intent or system document, and \`updated\` is set from the clock. Nothing else is changed.

## The Hub Line

The projects index at \`projects/projects.md\` holds exactly one line per project. When the brain has no index yet, write it first with the exact text of the brain config's \`projects-hub\` section (\`aide_brain\` with \`kind: "projects-hub"\` returns it), never one of your own. If it already links this project's note anywhere, add nothing. Otherwise add one line in the index's own style, such as \`- [[projects/<name>|<title>]] — <description>\`, under the list that fits. Never rewrite, reorder or remove any other line.

## Tools

Read with \`mcp__brain__read_note\`, find with \`mcp__brain__search_notes\`, create with \`mcp__brain__write_note\` (frontmatter passed as its own argument, never inside the content), change fields with \`mcp__brain__update_frontmatter\`, and add the hub line with \`mcp__brain__patch_note\`. Never the filesystem.
`;
