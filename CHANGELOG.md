# Changelog

All notable changes to `@aidemd-mcp/aidemd-mcp` (published as `@aidemd-mcp/server` up to 0.20.6 and as `@aidemd-mcp/aidemd` from 0.21.0 to 0.24.0) are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

Bullets that change an AIDE file format start with `[migration]` and carry `Detect`, `Migrate` and `Confirm` lines. The `aide-upgrader` agent reads those bullets at the end of every AIDE upgrade to bring a project's own files up to date.

## [Unreleased]

## [0.30.0] - 2026-12-21

### Added

- `aide_allow_path_read`, a new tool that lets `aide_discover` and `aide_read` read one folder outside the project. The folder is read-only and stays open until the server process ends. The agent gives the folder, a label and a reason (`system-root`, `system-component`, `contract` or `user-request`). A `user-request` reason needs the user's own words. Each allow is written to the session's history, and an allow that cannot be written is refused.
- Each machine now has one lasting AIDE id: a random UUID alone in a `machine-id` file in AIDE's per-user folder, outside every project.
  - `aide_init`, `aidemd-mcp init` and `aide_upgrade` create it when it is missing. They do not ask, and they never replace an existing id.
  - An unreadable or broken id file is named in the reply. It stops `aide_init` and `aidemd-mcp init`. `aide_upgrade` reports it and carries on.
  - `aide_info` reports the id as `machineId` and never writes it.
  - The id is separate from the telemetry install id. It exists whether telemetry is on or off, and it is never sent.
  - The brain uses it to record each project's folder per machine.
- On a fresh project, `aide_init` adds a `Project note (brain)` step. Once the brain is seeded, the agent makes sure the project has its note in the brain, following the brain's project-note guide, with this project's folder recorded under this machine's id. If the brain is not reachable yet, the first `/aide` boot after the restart checks for the note and writes it.
- [migration] Brain configs gain the `projects-hub` and `project-note` seed sections, and the Obsidian template's `orientation` section now points at the projects index and the project-note guide. **What you will see:** every existing brain config lacks the two new sections, so `aide_info` reports `brain-aide-invalid` (fault `missing-sections`) and `/aide` stops at boot. **What to do:** run `/aide:brain config` once per project. It adds the two sections after you confirm, and offers the new `orientation` text on its own.
  - Detect: `.aide/config/brain.aide` lacks the marker `projects-hub` or `project-note` (`aide_info` reports `brain-aide-invalid` with those sections missing), or `aide_upgrade`'s summary lists `orientation` in `staleSections`. A customized orientation is never listed there, and a config holding both markers with a current orientation never matches.
  - Migrate: `/aide:brain config`. The brain category inserts the two missing sections from the bundled template (adapted with the user for a backend other than the bundled one) and previews and applies the stale orientation through `brainChange` and `beforeHash`. Seeding then writes `projects/projects.md` only when the brain has no projects index, and never touches an existing one. It also writes `projects/guide/project-note.md` when that file is absent.
  - Confirm: per file: the two missing sections are inserted with one yes in the brain config flow, and the orientation change is offered on its own.
- AIDE recognizes the files of a system documentation project: `.aide/system.aide` (the system's root) and `component/<name>/component.aide` (one component, nesting as `component/<name>/component/<name>/component.aide`).
  - `aide_discover` tags them `[system]` and `[component]`, with their descriptions, ahead of intent specs. Neither file carries a status: git says what is approved.
  - A project whose `.aide` folder holds `system.aide` is a system project. There `aide_discover` returns every system and component file as written, each under its key path, or one component's folder when you name it. It then lists the files the system reader finds broken as `Broken (<k>):`.
  - In a system project `aide_validate` skips the checks that need code (missing, orphaned and approved-without-code specs, naming conflicts, orphaned research). In any project it reports a system or component file in the wrong place as `misplaced-spec`.
  - `aide_validate` does not yet check a system's contents or a root intent's `system` field.
- A root intent can carry a `system` field: the key of each system the project belongs to and the components of that system's graph the project holds. The field holds no folder. The `/aide` boot reads it (see Changed). Nothing yet checks its shape.
- A new methodology doc, `.aide/docs/system-specification-graph.md`, is installed with the others. It explains how a distributed system is documented and how an app's `system` field is written. It also says what AIDE does not do yet: no tool or agent writes the system's own files for you.

### Changed

- `aide_discover` can read a folder outside the project when this session allowed it with `aide_allow_path_read`. It maps the folder from the root of the project the path is in, headed `read-only, allowed as <label>`. Any other outside path is refused with a message that names `aide_allow_path_read`, whether or not the path exists.
- A path that does not exist, inside the project or an allowed folder, now answers `Path not found: <path>` instead of `No .aide files found. (searched in <path>)`.
- The `/aide` boot now reaches a project's system. From the root intent's `system` field it finds the system's note in the brain and takes this machine's folder. It opens that folder with `aide_allow_path_read`, checks the system's key with `aide_read`, and reads the graph with `aide_discover`. If the folder is unknown, it asks you once and records the answer in the note.
- The boot also makes sure the project has its note in the brain. When you say the project joins a system, it adds the `system` field to the root intent through the spec writer and shows it to you for approval.
- `aide_session_event` refuses a reported `folder_allowed` event with `refused: a folder allow is recorded by aide_allow_path_read itself, never reported; nothing recorded`. The observer's history shows each recorded allow as "Folder allowed for reading", with its label, reason and path.
- `brain-aide.md` now says where brain tool names belong: in the brain config and the notes it seeds, never in skills or agents. Switching backends then changes only the brain config and its seeds.
- The orchestrator and the research phase now take every date and time they write from the system clock, never from the conversation. An orchestrator that guessed the time in a long session had stamped notes hours ahead, on the wrong day.

### Fixed

- `aide_discover`'s project map no longer prints a quoted description with its YAML quotes when the spec's frontmatter is too long for the quick read (`— "Take payments: cards first"`). The map now shows the same text as the full read, for every kind of spec.

### Security

- **Breaking:** `aide_read` no longer reads any absolute path on the machine. A path outside the project is read only inside a folder this session allowed with `aide_allow_path_read`, with its siblings named by absolute path. Any other outside path is refused and nothing is read. `aide_read` and `aide_discover` refuse such a path the same way whether or not it exists, so neither reveals which files exist outside the project and the allowed folders.
  - Before: `aide_read({ path: "C:/other/project/.aide/intent.aide" })` read the file.
  - After: call `aide_allow_path_read({ path: "C:/other/project", label, reason })` first, then read.

## [0.29.1] - 2026-12-14

### Fixed

- The research skill and agents no longer read the research index out of the brain config. The `/aide` boot now calls `aide_brain` once, so the session knows how to use the brain; each research agent reads how only if it doesn't already know, may use every brain tool available (the brain is the MCP server keyed `brain`), and reads the research index, rubric and note template as notes in the brain. A brain's own research notes are what the agents follow, so a brain that runs its own research flow keeps working.

## [0.29.0] - 2026-12-14

### Changed

- Intent specs name nothing outside their own root intent. A spec may name its project's own modules and published packages, a package the project installs (by package name) and data it reads or writes (by the place's role, never a path), but never another project, what another project does, or who uses what it provides: a package "provides an API that does X", never "an API for app Y". How projects work together belongs in the system intent above them. A project that is part of a distributed system says so in its root intent and names where the system doc is kept; no spec below the root mentions the doc, because a component is described by what it imports and what it provides, never by who consumes it. `aide-spec.md` states the rule with examples, the `aide-spec-writer` agent follows it, and the `aide-aligner` agent's new root-intent scan flags lines that break it, asking the user about a line that names no project but describes another project's behaviour.
- [migration] Intent specs that name another project are listed for review.
  - Detect: an intent spec with a line that names another project, describes what another project does, or names who uses what this project provides, by the root-intent test in `aide-spec.md` ("read the line as if this project were the only one that exists"). A line naming the project's own modules or published packages, a package it installs, or a place it reads or writes by role never matches.
  - Migrate: nothing is changed in this upgrade. The upgrader lists each matching spec with the line and the project it names. The fix waits until the project has a system intent to move the line to; then `aide-spec-writer` moves it and rewrites what remains, which returns the spec to `proposed` for the user's approval.
  - Confirm: per file: show the line, the project it names, and where it would go.
- The research phase follows a gather, score and audit method. The orchestrator captures each research note with the user (its domain, the 1–3 questions it must answer and how long it stays fresh) and asks before gathering. `aide-domain-expert` gathers: every factual claim carries a footnote and every source a type label (Primary, Secondary, Expert, Community or Anecdote). The new `aide-research-scorer` agent then grades the note against the brain's research rubric with its web tools removed, so it can only grade what was filed, and writes a confidence from 1.0 to 10.0 and a tier: trusted from 7.5, usable from 5.0, draft below. The new `aide-research-auditor` agent re-checks a note past its freshness window, calls each source live, changed or gone, and recommends a refresh, a lower tier, a new gather or archiving, which the user chooses.

- [migration] Brain configs gain the research rubric and research template sections, and the research index section names them and the brain tools that reach them.
  - Detect: `.aide/config/brain.aide` lacks the marker `research-rubric` or `research-template`, or `aide_upgrade`'s summary lists `research-index` in `staleSections`.
  - Migrate: `/aide:brain config`. The brain category inserts the missing sections, then previews and applies the stale research index through `brainChange` and `beforeHash`; the seeding step then writes `research/rubric.md` and `research/template.md` into the brain when they are absent, leaving notes already at those paths untouched.
  - Confirm: per file, one change at a time, as the brain category already asks.

### Fixed

- An AIDE upgrade converts only the kanban board of the project it runs in. The 0.28.0 board migration told the `aide-upgrader` agent to convert every project's board in the brain in one batch, so upgrading one project rewrote the boards of all the others. Its entry now covers the upgrading project's board alone, the upgrader holds that rule even when an entry says otherwise, and the `kanban-maintainer` agent reports a board still on an older layout, naming the upgrade that converts it, instead of misreading it. Boards already converted by an earlier run stay as they are: the conversion keeps every field and body.

## [0.28.0] - 2026-12-11

### Changed

- Kanban boards follow brain-md's board contract (`@aidemd-mcp/brain-md-contract` 0.2.0). Each project keeps its tasks in one `tasks/` folder, and a task's `status` (`backlog`, `todo`, `in-progress`, `in-review`, `done` or `archived`) is its state, so no change of state moves a file. A task's status is independent of its sprint, any number of sprints may be active, and sprints move planned → active → closed (`closedAt`) → archived (`archivedAt`), with a planned sprint that never ran archived directly. The `blocked-by` key is now `blockedBy`. The two-active-sprints and outside-sprint cleanup rules are gone. The bundled kanban index and guides, the `kanban` skill and the `kanban-maintainer` agent teach the new form, and Close Sprint can archive a sprint. The observer's Board, Backlog, Epics and Roadmap tabs still read the old folders, so they show a converted board as empty; the board views move to aidemd-supervisor.
- [migration] Brain configs gain the status-based kanban sections.
  - Detect: `.aide/config/brain.aide` for which `aide_upgrade`'s summary lists `orientation`, `kanban-index` or any `kanban-*` guide section in `staleSections`. A customized section is never listed there, and neither is a current one, so neither matches.
  - Migrate: `/aide:brain config`, which previews and applies each stale section through `brainChange` and `beforeHash`.
  - Confirm: per file, one change at a time, as the brain category already asks.
- [migration] Kanban notes already seeded into the brain are offered the status-based text.
  - Detect: `kanban/kanban.md` or a `kanban/guide/<operation>.md` note for which `aide_upgrade` with `category: "brain"`, `brainChange: <its marker>` and `seedText: <the note as read>` answers `seed-change`. A note answering `seed-current` or `seed-customized` never matches.
  - Migrate: `/aide:brain config` shows each note's before and after and, on the user's yes, writes the new note through the brain's write tool.
  - Confirm: per file.
- [migration] Kanban boards move task state from folders into each task's `status` field.
  - Detect: this project's board in the brain (the folder named by the `Kanban project tag:` line), read through the brain's tools: a `.md` note anywhere under `kanban/<project>/` other than directly in `tasks/`, `sprints/` or `epics/` (the old `board/<column>/`, `backlog/` and `archive/` folders, and the pre-sprint `todo/`, `in-progress/`, `in-review/` and `done/`); a note in `tasks/` with a `blocked-by` key or no `status`; or a sprint note with `status: closed` and no `closedAt`. A migrated board, a new board and an empty old folder (the brain's tools cannot remove folders) never match.
  - Migrate: the `aide-upgrader` agent carries it out through the brain's tools, never the kanban skill. For each task note outside `tasks/`: set `status` from its folder (`board/todo/` and `todo/` → `todo`, `board/in-progress/` and `in-progress/` → `in-progress`, `board/in-review/` and `in-review/` → `in-review`, `board/done/` and `done/` → `done`, `backlog/` → `backlog`, `archive/` → `archived`), rename a `blocked-by` key to `blockedBy` keeping its value, leave every other field and the body as they are, then move the note to `kanban/<project>/tasks/<slug>.md`. Rename `blocked-by` to `blockedBy` on any note already in `tasks/`. Give each closed sprint with no `closedAt` the value `<its end>T23:59:59`. Sprint statuses, `sprint` and `epic` fields stay as they are. A slug already in `tasks/`, or a note in `tasks/` with no `status`, is asked about, never overwritten or guessed. A run cut off anywhere still matches Detect and a rerun finishes only what is left. Only the upgrading project's own board is converted. Every other project's board waits for an upgrade run in that project, even though all projects share one kanban index and guides; until then the `kanban-maintainer` agent reports that board as on an older layout instead of reading it. The confirmation shows the count of tasks per old folder and their new status.
  - Confirm: once, as a batch.
- `aide_session_event`'s `task` report takes the actions `begin`, `plan`, `move` and `archive`. A `move` must name the task's status (`backlog`, `todo`, `in-progress`, `in-review`, `done` or `archived`), whatever its sprint; no other action carries one, and the free-text `column` is gone. The `aide-observer` skill reports each task as its own work changes, and the orchestrator tracks tasks rather than pipelines: one pipeline can serve several tasks, and each moves when its own work lands. Session history reads "Began task", "Planned task", "Moved task … → In Review" and "Archived task". Task lines recorded by earlier versions (`picked`, `moved`) no longer show in history: they are skipped like any line the reader does not know, and nothing else in the log is affected.
- `session.aide` tracks several open tasks at once: the state summary names every task in progress, each `## Kanban` line carries the task's status (backlog, todo, in-progress, in-review, done or archived) instead of a board column, and the record is rewritten whenever a task closes, not only when a feature does. A line still written with a column name reads as that status, so existing files need no change.

### Fixed

- The `kanban` skill records a project's `Kanban project tag:` line outside AIDE's block in `CLAUDE.md`, never between the `<!-- aide-methodology -->` markers, where the next AIDE upgrade would delete it.

## [0.27.0] - 2026-12-08

### Changed

- The observer reads boards through brain-md's board contract (`@aidemd-mcp/brain-md-contract`). A task's title comes from the `# ` heading on its note's first line, and its priority is read the contract's way. A task, sprint or epic note that does not match brain-md's format still shows as before, marked "Not brain-md format", with the reasons in the task's details. Nothing is hidden.

## [0.26.2] - 2026-12-08

### Fixed

- `aidemd-mcp observer start` (and `--detach`, and so `upgrade --in-place`) works from any folder. Run from a folder that holds your AIDE folder, such as your home folder, it no longer refuses to start, or stops the observer it just started; it prints the observer's home page link instead of a project's.

## [0.26.1] - 2026-12-08

Upgrading from 0.26.0 or older: after installing, run `aidemd-mcp observer stop`, then `aidemd-mcp observer start --detach` once, so the observer runs the new version. From 0.26.1 on, `aidemd-mcp upgrade --in-place` does both.

### Added

- `aidemd-mcp observer stop [--force]` stops the running observer, whatever its version, and reports stopped, not running, or stuck with its process id. `--force` ends only the recorded observer, and only after confirming it answers on its recorded port.
- `aidemd-mcp observer scan` lists every port the observer may use (your port first) as free, an observer (with its version, process id and whether it is the recorded one) or another program. It changes nothing.
- `aidemd-mcp upgrade [--to <version>] [--in-place]` installs the package globally and reports the version actually installed. Afterwards it warns when an older observer is still running; `--in-place` stops it and starts the new one, and only when one was running. A failed install leaves the observer alone.

### Fixed

- After a global upgrade, a still-running older observer no longer serves the new version's page as a blank white screen: the observer serves the page files it loaded when it started.
- A running server no longer reports a version that `npm i -g` installed after it started: it reads its version once, at start. `aide_info` reports the running version as `serverVersion` and the version now on disk as `onDisk` (`{ version, newer }`), stated as fact with no advice to reconnect or restart. The behind notice carries `latestOnDisk` and no longer offers to install a version that is already installed.
- The `aide-qa` agent quotes frontmatter values that contain a colon and reads its `todo.aide` back, so a fix list never has a header `aide_frontmatter` cannot read.
- The note the server sends when a project's skills still call the old observer tools now tells the agent only to run the `aide-upgrade` skill to its end, then start a new session. It no longer sends the agent to call `aide_upgrade` directly for a partial list of categories with one yes, which skipped the per-category questions, the `reference` and `retired` categories and the `aide-upgrader` step.
- When npm is missing, slow or gives no answer, `aide_upgrade`, `aide_init`, `aidemd-mcp init` and `aide_info` no longer call the aide server "not installed globally" or tell you to reinstall it. The check is reported as unchecked, with no drift and no install command. A server running from the global install no longer asks npm at all, and each call asks npm at most once, so the MCP and hooks categories can no longer disagree.

### Changed

- `aidemd-mcp view` is now `aidemd-mcp observer start`. It serves in the terminal by default; `--detach` starts it in the background, prints the link and exits.
- Starting the observer never replaces or stops a running one. It prints the running observer's link, and when that one is older than the installed version, says to run `observer stop`, then `observer start`.
- After a stop, the next start reuses the last port and token, so open links keep working.
- An unknown command word prints the command list and exits 1 instead of starting the MCP server.
- The observer's shutdown request needs the stop command's marker, so an observer is stopped only on purpose.
- `globalPackage` and `globalSwitch` in `aide_init` and `aide_upgrade` results carry `state` (`installed`, `missing` or `unchecked`) instead of `installed`.

### Removed

- The `aidemd-mcp view` command (no alias), with its `--kanban` option and the deprecated `--brain`. Each project's board always comes from its own brain config.

## [0.26.0] - 2026-12-07

### Added

- Usage telemetry, on by default, that sends nothing until a person has seen its notice. Once a day the observer adds up the previous day's use into one small ping: counts of sessions, pipeline phases and how long they took (in coarse buckets), QA results and AIDE tool calls, plus your AIDEMD version, how it was installed (global, npx or other), OS, Node major version, which agent ran it (Claude Code, Cursor or other) and a random id we can't trace back to you. It never sends paths, project or task names, prompts, code, arguments or error text. Days missed while no observer ran go out late, for the last 7 days only. Pings go to the AIDEMD listener at `https://telemetry.aidemd.dev/ping`.
- The notice shows once at the end of `aidemd-mcp init` in an interactive terminal, and on the observer page, where only a click on "Got it" counts. Nothing is sent on the day the notice is recorded, and never from CI.
- `aidemd-mcp telemetry on|off|status|reset`. `status` says whether a ping would be sent, which switch decided it, and prints the exact next ping without sending it. `reset` makes a new random id. The observer page has the same on/off switch.
- `DO_NOT_TRACK=1` and `AIDEMD_TELEMETRY_DISABLED=1` turn telemetry off. Any AIDEMD process that sees either one saves "off" in your per-user setting, so an observer started without it stays off too; only `aidemd-mcp telemetry on` or the page's switch turns it back on.
- Two new per-user files, outside every project: `telemetry.json` (the setting) and `telemetry/tally/` (one small file per server process per day, deleted after 7 days or once sent).

- Three session tools replace the observer tools. `aide_orchestration_begin` is called once by `/aide`, first: it records that the session ran `/aide` and runs the one-open-session check. `aide_session_event` reports each action and re-checks on every report. `aide_session_end` closes another open session of the project after the user's yes. Every reply gives what the call recorded, then the verdict (`clean`, `HALT` or `ERROR`), then the page.
- Every conversation gets a session log, whether or not it runs `/aide`: the session-start hook opens it, the end hook closes it, and a prompt or tool call in a closed conversation reopens it.
- `/clear` and compaction are recorded in the session log. `/clear` keeps the conversation's one log: the hook joins the new session id to it by the Claude Code process id (`CLAUDE_PID`). `/clear` is still not recommended inside an `/aide` session; the agent asks you to open a new session instead.
- A per-project status index (`status-index.json`, per-user, outside the project) makes the one-open-session check fast; it is a cache, rebuilt from the logs whenever it disagrees with them.
- The observer page labels the new log lines (session opened, orchestration began, closed, reopened, held, hold lifted, cleared, compacted) and shows a held session as "Held · waiting on" the session that holds it.
- Usage pings now go to the AIDEMD listener at `https://telemetry.aidemd.dev/ping`, in format version 2 of the published ping format `@aidemd-mcp/telemetry-contract` (a pinned runtime dependency), and every ping passes that package's check before it is posted.
- Pings count `projects` (the number of projects with a session that day, never their names, paths or keys) and `sessionsPerProject`.

### Changed

- The `aide-architect` agent now searches for callers that compare a value against a single member of a union or decision chain when a plan adds a member or a row ahead of it, since the type checker does not flag them, and plans a guard on the fact it protects rather than on the decision value.
- The `aide-orchestrator` skill now forbids starting a separate agent session in the project (a side, handed-off, background or cloud session). All delegated work runs in subagents inside the one session; when a fresh session is needed, the agent tells you and you open it.
- The Claude Code hooks now start the observer page when it is down. No tool starts it any more, and whether it runs never changes the one-open-session verdict.
- A HALT only informs: the session stays recorded and open, the agent tells you which other session holds the project and waits, and closing either one is always your call.
- Whether a session is closed now comes from the newest status line in its log (`closed`, `reopened`). A session with no status line, an older log or an old ended mark reads open, so it is checked and you are asked, never closed silently.
- The usage ping is contract version 2: its tool counts use the three new tool names (a call under an old name counts as `unknown`), and it counts only sessions that ran `/aide`.
- A project whose installed `aide-observer` skill still calls `aide_observer_start` gets a note at server start asking the agent to upgrade the project's AIDE files first.
- [migration] The tool reference pages `aide_observer_start`, `aide_observer_event` and `aide_observer_end_session` are replaced by `aide_orchestration_begin`, `aide_session_event` and `aide_session_end`.
  - Detect: `.aide/reference/tools/aide_observer_start.md` is present in the project.
  - Migrate: `aide_upgrade` with the `reference` category installs the three new pages and the updated `index.md`; its `retired` category removes the three `aide_observer_*` pages when they are unedited, and keeps and names any page the user changed.
  - Confirm: once, as a batch.
- The telemetry notice and the README name every field the ping holds, say the listener derives the country from the sender's address on arrival and never stores or logs it, and say how to see and switch off what is sent.
- Telemetry stays off for the whole UTC day the notice was seen, whichever process recorded it.
- Only `201` and `200` from the listener count as delivered. A ping the check refuses is never posted: its day is dropped and only the check's error code is logged. A listener refusal logs only its reason.
- The agent kind is counted once per server process start, not once per session.
- A stored install id that is not a random version-4 UUID is dropped and the notice is shown again, which draws a new one; an off setting stays off.
- A `telemetry.json` that exists but cannot be read (cut off by a crash, broken by a hand edit, or from an unknown version) counts as off, never as "not asked yet": showing the notice again does not turn telemetry on, `aidemd-mcp telemetry status` and the observer page say the file could not be read, and only `aidemd-mcp telemetry on` or the page's switch turns it back on. A missing file still means starting over.
- No ping is sent, and no day is used up, while AIDEMD's own version cannot be read; one plain line says so.
- A session's length now runs from its first to its last recorded event, the session guard's own status lines included, so it measures how long the session was open. A session counts on the UTC day of its first recorded event.
- AIDEMD now runs on zod 4 (pinned to `4.6.7`, the version the telemetry contract and listener use; the MCP SDK floor is `1.29.0`), so the wording of tool input validation errors changes: a missing field now reads `Invalid input: expected string, received undefined` instead of `Required`.

### Removed

- The tools `aide_observer_start`, `aide_observer_event` and `aide_observer_end_session`. They have no aliases: a project still calling them must upgrade its AIDE files.
- The one-time carry of per-user files from the old Windows folder `%LOCALAPPDATA%\aidemd`. Anything still there stays where it is and is no longer read.
- The per-project `ended/` folder of ended marks. It is no longer created; old marks in it are left alone and not read.

## [0.25.1] - 2026-12-03

### Fixed

- `aide_upgrade` now updates the `.aide/bin/aide-tree.mjs` launcher with the `methodology-docs` category. Before, `aide_info` kept listing `bin/aide-tree` as outdated and no upgrade could clear it, and a launcher from before 0.25.0 still loads the old package name, so the intent-tree command fails on a machine without it.

## [0.25.0] - 2026-12-03

### Changed

- AIDE ships no slash commands. The `/aide:*` commands are now hidden skills: `aide-spec`, `aide-research`, `aide-synthesize`, `aide-plan`, `aide-build`, `aide-qa`, `aide-fix`, `aide-align`, `aide-refactor`, `aide-brain`, `aide-upgrade` and `aide-update-playbook`; `/aide:handoff` is gone, since the `aide-handoff` skill already did its job. You type `/aide` and talk to the agent; it runs the right skill for each request.
- The `kanban` skill is hidden too. Ask for board work in plain words ("move that task to Done") and the agent runs it.
- [migration] The old `/aide:*` command files are retired; each phase is now a hidden `aide-*` skill that `/aide` runs.
  - Detect: a file named `align.md`, `brain.md`, `build.md`, `fix.md`, `handoff.md`, `plan.md`, `qa.md`, `refactor.md`, `research.md`, `spec.md`, `synthesize.md`, `update-playbook.md` or `upgrade.md` in the `aide` folder of the framework's command folder (for Claude Code, `.claude/commands/aide/`).
  - Migrate: the `aide-*` skills arrive through `aide_upgrade`'s `skills` category; the old files go through its `retired` category, which removes each one whose content matches a version AIDE released, then the `aide` folder if nothing else is left in it, and keeps and names any file the user edited. The confirmation lists the files to remove and names each edited file that stays. Never a hand delete, and nothing else in the command folder is touched.
  - Confirm: once, as a batch.
- The brain config's `config` section no longer names a slash command. `aide_upgrade` offers the new text as an outdated section, through the brain config flow.
- `aide_init` and `aide_upgrade` install the aide-tree launcher with the `methodology` category.
- The package is now `@aidemd-mcp/aidemd-mcp`, and the repository is `aidemd-mcp/aidemd-mcp`. The product name, AIDEMD, and the `aidemd-mcp` and `aidemd` commands stay the same. Install it with `npm i -g --force @aidemd-mcp/aidemd-mcp`: `--force` is needed once while an older package (`@aidemd-mcp/aidemd` or `@aidemd-mcp/server`) still owns the `aidemd-mcp` command. `aidemd-mcp init`, the hooks category and the mcp category all hand out that command when they find an older package.
- [migration] The aide MCP entry and AIDE hooks name `@aidemd-mcp/aidemd-mcp` instead of either older package name.
  - Detect: `.mcp.json`'s `aide` entry launches `@aidemd-mcp/server` or `@aidemd-mcp/aidemd` through npx (the name followed by `@` or the end of the argument, never by `-mcp`), or an AIDE hook command in the framework's settings names either older package.
  - Migrate: `aide_upgrade`'s `mcp` category moves an older-name pin straight to `@aidemd-mcp/aidemd-mcp@<version>` when given a `targetVersion`, or else switches the entry to the global `aidemd-mcp` command once `@aidemd-mcp/aidemd-mcp` is installed globally (`npm i -g --force @aidemd-mcp/aidemd-mcp`). The `hooks` category rewrites hooks that name an older package. A project on `@aidemd-mcp/server` goes straight to the new name, never through `@aidemd-mcp/aidemd`. Never a hand edit.
  - Confirm: once, as a batch.

### Added

- `aide_upgrade` has a `retired` category: it removes files AIDE once installed and no longer ships, but only those unchanged since an AIDE release, and keeps and names any you edited. Every published package carries the fingerprints of each released version of those files.

### Removed

- The `commands` category of `aide_init` and `aide_upgrade`, and every `/aide:*` command file.

## [0.24.0] - 2026-12-01

### Changed

- Sprints are named after their goal, not a date: the kanban index and the Plan Sprint and Manage guides use names such as `first-release`, the index lists good names with their goals and the tasks they combine, and names to avoid, and an agent asks the user for the name and bases any suggestion on the goal. A sprint already named after a date stays as it is unless the user renames it.
- The kanban index says which tasks belong in a sprint together: several related tasks reaching one goal, only the tasks that goal needs or that share its part, blockers no later than what they block, large work as an epic over several sprints, and the rest left in the backlog. Plan Sprint proposes the groups with one reason per task and names any task that doesn't fit and any group holding one task.
- Plan Sprint says how to rename a sprint, the active one included: the note takes the new name first, then each of its tasks, and running it again finishes a rename that was cut off.
- Moving a kanban board to sprints no longer puts every task on the old board into one sprint: `/aide:upgrade` asks which of them join it, and the rest go back to the backlog. The sprint's name follows its goal. The 0.23.0 board entry below says so.
- The kanban skill also answers to renaming a sprint.
- The `aide` skill, which `/aide` loads, is a short router: it runs `aide-observer`, then the new `aide-orchestrator` skill, which holds the orchestrator and its boot. An agent no longer sees the boot before the observer has passed. The block AIDE keeps in the project's instructions file says so and no longer names a command file.
- The skills AIDE runs for itself (`aide-orchestrator`, `aide-observer`, `aide-handoff`, `aide-brain-author`, `brain` and `study-playbook`) are hidden from the `/` menu with `user-invocable: false`. Agents still run them.
- [migration] Brain configs gain the new sprint naming, grouping and rename text.
  - Detect: `.aide/config/brain.aide` for which `aide_upgrade`'s summary lists `kanban-index`, `kanban-manage` or `kanban-plan-sprint` in `staleSections`. A customized section is never listed there, and neither is a current one, so neither matches.
  - Migrate: `/aide:brain config`, which previews and applies each stale section through `brainChange` and `beforeHash`.
  - Confirm: per file, one change at a time, as the brain category already asks.
- [migration] The kanban index, Manage and Plan Sprint notes already seeded into the brain are offered the new text.
  - Detect: `kanban/kanban.md`, `kanban/guide/manage.md` or `kanban/guide/plan-sprint.md` for which `aide_upgrade` with `category: "brain"`, `brainChange: <its marker>` and `seedText: <the note as read>` answers `seed-change`. A note answering `seed-current` or `seed-customized` never matches.
  - Migrate: `/aide:brain config` shows each note's before and after and, on the user's yes, writes the new note through the brain's write tool.
  - Confirm: per file.

### Removed

- The `/aide` command file, `.claude/commands/aide.md`. Claude Code loads a skill over a command of the same name, so typing `/aide` has been loading the `aide` skill and the command never ran. `/aide` works as before.
- [migration] The `/aide` command file is gone.
  - Detect: `.claude/commands/aide.md` exists in the project.
  - Migrate: nothing for the upgrader to write. Follow-up for the caller: show the user any text in the file that is not AIDE's own, then delete that one file. The `.claude/commands/aide/` folder stays.
  - Confirm: per file.

### Fixed

- A session could run the whole `/aide` boot before the observer, and so before a HALT: the instruction to run the observer first was in the command file that never loaded.

## [0.23.0] - 2026-12-01

### Added

- Jira-style sprints, epics and a roadmap for the kanban board. The board's columns (Todo, In Progress, In Review, Done) hold only the active sprint's tasks and sit in the project's `board/` folder, beside `backlog/`, `archive/`, `sprints/` and `epics/`. The backlog holds every other unfinished task, and tasks finished in a closed sprint move to `archive/`. Sprints live in `sprints/<name>.md` (goal, start, end, planned, active or closed) and epics in `epics/<slug>.md` (title, goal, optional target date, open or done). Tasks gain optional `sprint`, `epic`, `blocked-by`, `related` and `target` fields, and those fields alone say which sprint and epic a task belongs to: no note lists tasks, and nothing is ranked by hand. The roadmap is worked out each time it is shown, from tasks and sprint dates.
- Four new kanban guides seeded into the brain: Plan Sprint, Start Sprint, Close Sprint and Epic. Starting a sprint marks it active first and then moves its tasks onto the board. Closing one asks once where unfinished tasks go (any planned sprint, a new sprint or the backlog), archives the Done tasks and marks the sprint closed last, so a run cut off halfway is finished by running it again.
- The observer page's board names its active sprint and its dates, and a Backlog, Epics and Roadmap view opens from the board's toolbar. The board is empty with no active sprint. Backlog lists every unarchived task grouped by sprint, the active one first, with an epic filter. Epics lists each epic's tasks. Roadmap is a read-only timeline of epics and their sprints at a Weeks, Months or Quarters scale, where opening a sprint shows its tasks.
- `aide_upgrade`'s brain category previews one seeded brain note: `brainChange: <seed marker>` with `seedText` (the note as read) answers `seed-change` with a before and after, `seed-current`, or `seed-customized` for a note the user edited. It never writes the brain. `/aide:brain config` uses it to offer each outdated kanban guide for replacement, one note at a time, only on the user's yes.

### Changed

- The kanban index and the Create, Work, Manage, Move, Complete and Stash guides are rewritten for sprints and for the `board/` folder. Create puts a new task in the backlog unless a sprint is named. Manage's Done-overflow archive rule is gone; closing a sprint replaces it. The index also says which tasks are open, how a listing is grouped and ordered, and how to confirm a change landed.
- The kanban skill and the `kanban-maintainer` agent hold no board rules of their own. Where the board is, what it records, its operations and the tools that reach it all come from the kanban index and guides in the brain, so both work with any backend.
- The `aide-upgrader` agent may now read the brain when a `[migration]` entry's Detect names brain content, and carries out a brain-side migration the user approved, such as moving a kanban board. `/aide:upgrade` asks about the board of the project it runs in, and no other, collects what the move needs and hands it to the agent. Seeded notes and the brain config stay with `/aide:brain config`.
- `aide_scaffold` accepts a file's frontmatter content along with the request and writes the file in its format with whatever was passed, leaving the rest as placeholders. Nothing but the folder and the type is required. At the structure gate the `aide-architect` agent creates the proposed folders this way, passing each one's path and description, and fills in nothing by hand.
- [migration] Brain configs gain the four new kanban guide sections, and the orientation, config and kanban sections change for sprints.
  - Detect: `.aide/config/brain.aide` lacks any of the markers `kanban-plan-sprint`, `kanban-start-sprint`, `kanban-close-sprint` or `kanban-epic`, or `aide_upgrade`'s summary lists its orientation, config or a kanban section in `staleSections`.
  - Migrate: `/aide:brain config`. The brain category inserts the missing sections, then previews and applies each stale section through `brainChange` and `beforeHash`.
  - Confirm: per file, one change at a time, as the brain category already asks.
- [migration] Kanban guides already seeded into the brain are offered the new text.
  - Detect: `kanban/kanban.md` or a `kanban/guide/<operation>.md` note for which `aide_upgrade` with `category: "brain"`, `brainChange: <its marker>` and `seedText: <the note as read>` answers `seed-change`. A note answering `seed-current` or `seed-customized` never matches.
  - Migrate: `/aide:brain config` shows each note's before and after and, on the user's yes, writes the new note through the brain's write tool.
  - Confirm: per file.
- [migration] Kanban boards move to sprints, with their columns in a `board/` folder.
  - Detect: the folder structure of this project's board in the brain, read through the brain's tools: a `todo/`, `in-progress/`, `in-review/` or `done/` folder directly under `kanban/<project>/`, with anything in it. Those folders under `kanban/<project>/board/` are the new form. An empty old column folder, which a move leaves behind because the brain's tools cannot remove folders, never counts; `backlog/`, `archive/` and sprint notes never count either, so a migrated board, a new board and a board with no sprint never match.
  - Migrate: the `aide-upgrader` agent carries it out through the brain's tools, never the kanban skill, with the values `/aide:upgrade` got from the user, in this order. (1) When the old `todo/`, `in-progress/` or `in-review/` holds a task, ask the user which of those tasks belong in the sprint, and move the ones left out to `backlog/`, with no `sprint`. (2) Only when those three folders still hold a task: take the project's active sprint when it has one, which is also what a rerun finds; otherwise ask the user for its goal, its name (named after the goal, never a date; lower-case letters, digits and hyphens, and not one `sprints/` already holds), start date and end date, and write `sprints/<name>.md` with the frontmatter fields `goal`, `start`, `end` (both dates `YYYY-MM-DD`) and `status: active`, and the body `# <name>` and nothing else. (3) Set that `sprint` on every task in those three folders that names none. (4) Move the tasks: `todo/` to `board/todo/`, `in-progress/` to `board/in-progress/`, `in-review/` to `board/in-review/`, and the tasks in the old `done/` column to `archive/`, where they need no sprint. What `backlog/` already held stays as it is, unassigned. A board with tasks only in its old `done/` column needs no sprint. A slug already at its target, a task in those three folders naming another sprint, or two active sprints is asked about, never overwritten or guessed. A run cut off anywhere still matches Detect and a rerun finishes only what is left; emptied old folders may stay and match nothing.
  - Confirm: per file: the upgrading project's own board, and no other project's.

### Fixed

- Every approval question shows its content in chat again: the folder tree with its descriptions, the spec, the plan. 0.22.0 told the agent to point to the files only, so a user on a phone, or without the observer, had nothing to read. What is being approved is still on disk first.

## [0.22.0] - 2026-11-30

### Added

- Intent specs record whether the user has approved them: `approval: proposed` or `approved`, separate from `alignment`. New specs start `proposed`, and the agents set a spec they revise back to `proposed`. `aide_frontmatter` reads and writes it, and refuses to approve a spec while any spec above it is not approved, or a plan or brief while its own spec is not. When a parent goes back to `proposed`, its children keep their approval. A spec recording none counts as approved.
- `aide_move`: previews, then on confirmation moves or renames a planned module folder that holds only intent specs, child folders included. It corrects the specs' scopes, returns them to `proposed` and `unreviewed`, lists the session-record lines naming the old path, and, once the session has reported its start, records the move for the observer's history. It refuses a folder holding anything else at any depth.
- `aide_discard`: lists, then on confirmation removes a planned module folder the user turned down. It refuses unless the folder holds nothing but proposed intent specs at any depth, and removes only what it listed.
- The observer shows proposed folders and specs, marked as proposed in the tree and in Details, and opens the tree down to them, also when they arrive while the page is open. A spec counts as waiting for the user only while it is proposed.

### Changed

- The structure gate puts the whole proposal on disk before asking: the architect creates every proposed folder with a short proposed spec in it, and no code. The agent asks by pointing to the files, for specs and plans too, instead of pasting them into chat.
- `aide_scaffold` creates no plan beside a spec that is not approved, and returns a refusal as an error. The implementor builds under no unapproved spec.
- `aide_validate` reports a code-less spec as `approved-without-code` instead of `orphaned-spec`, never reports a proposed one, and flags a missing or invalid `approval`. `orphaned-spec` is left for a code-less spec whose approval cannot be read.
- `aide_discover` and the terminal tree mark proposed specs.
- [migration] Intent specs of built modules record `approval`.
  - Detect: an intent spec (any `.aide` file that is not a plan, brief, todo list, research file, session record or brain config) with no `approval:` in its frontmatter, whose folder or a folder beneath it holds code, or holds a plan beside the spec that is approved or completed. The project root intent spec with no `approval:` matches too. A spec already recording `approved` or `proposed` does not match.
  - Migrate: `aide_frontmatter` with `field: "approval"` and `value: "approved"`, specs nearest the root first, because a spec is not approved below one that is not.
  - Confirm: once, as a batch.
- [migration] Intent specs with nothing built yet record `approval`.
  - Detect: an intent spec (any `.aide` file that is not a plan, brief, todo list, research file, session record or brain config) with no `approval:` in its frontmatter, whose folder and the folders beneath it hold neither code nor an approved or completed plan. The project root intent spec never matches.
  - Migrate: `aide_frontmatter` with `field: "approval"`, after the batch above: `approved` when the user has agreed to the spec, `proposed` when it is still a proposal.
  - Confirm: per file, offering the folder's git history and any mention in `.aide/session.aide` as evidence.

### Fixed

- AIDE's hooks setup (`aidemd-mcp init`, `aide_init` and the `/aide:upgrade` hooks category) now adds `.claude/settings.local.json` to the project's own `.gitignore` even when this machine's global git excludes already ignore it. Before, a global rule such as `**/.claude/settings.local.json` meant no project line was written, so teammates, CI and fresh clones saw the file as untracked and could commit one machine's hook paths. The decision now reads only the project's root `.gitignore`. A line that already covers the file (`.claude/settings.local.json`, `/.claude/settings.local.json`, `**/.claude/settings.local.json`, `.claude/` or `/.claude/`) is kept and nothing is added. A later `!` line counts as un-ignoring it, so the line is appended at the end. A project that isn't a git repository still gets no `.gitignore` line. In a project whose hooks are otherwise current, `aide_info` lists `hooks` until the line is added.
- `aidemd-mcp init` no longer defers AIDE's hooks to `/aide:upgrade` when the only change to an existing file is adding that one line to `.gitignore`. It applies the hooks in the same run and reports the `.gitignore` as updated.

## [0.21.1] - 2026-11-29

### Fixed

- `aidemd-mcp init` on a machine that still has `@aidemd-mcp/server` installed globally (and not `@aidemd-mcp/aidemd`) no longer fails with npm's "File exists" error and a hint about permissions or network. Init now checks for the old package before its global install, stops with nothing written, and says to run `npm i -g --force @aidemd-mcp/aidemd`, which keeps the old package in place so other projects' hooks keep working, then run init again. A machine with both packages installed is not affected.

## [0.21.0] - 2026-11-29

### Changed

- The npm package is now `@aidemd-mcp/aidemd`, and the repository is `github.com/aidemd-mcp/aidemd`. Install with `npm i -g @aidemd-mcp/aidemd`. The command stays `aidemd-mcp`, so `.mcp.json` entries keep working, and the package also installs the shorter `aidemd` command for the terminal. The MCP Registry entry is now `io.github.aidemd-mcp/aidemd`. `@aidemd-mcp/server` gets one last release, 0.20.6, that moves existing installs over, and is then deprecated.
- [migration] A machine still running `@aidemd-mcp/server` switches to `@aidemd-mcp/aidemd`.
  - Detect: `.claude/settings.local.json` holds an AIDE hook command that names the old package (`node "…/@aidemd-mcp/server/…" hook` or an `npx … @aidemd-mcp/server … hook` form). A project whose hooks name `@aidemd-mcp/aidemd`, or run the bare `aidemd-mcp hook`, does not match.
  - Migrate: first run `npm i -g --force @aidemd-mcp/aidemd` via Bash. `--force` lets it take over the `aidemd-mcp` command from the old package; do not uninstall `@aidemd-mcp/server` here, because other projects on the machine may still run hooks from its folder. Then apply `aide_upgrade`'s `hooks` category, which rewrites AIDE's hooks to the new package; never edit the settings by hand. Follow-up for the caller: `@aidemd-mcp/server` is still installed. Ask the user whether any other project on this machine still uses it (a project where `/aide:upgrade` has not run since this release). Only when the user says none does, run `npm uninstall -g @aidemd-mcp/server && npm i -g @aidemd-mcp/aidemd`; the uninstall also deletes the shared `aidemd-mcp` command, so the reinstall must follow it.
  - Confirm: once, as a batch.
- The `aide-upgrader` agent hands back any follow-up a `[migration]` entry names for the caller, and `/aide:upgrade` asks the user before carrying it out.
- The `/aide` orchestrator never starts an `/aide` session itself. The user opens every `/aide` session; when they say "let's start a new session", the agent makes sure the session record is current and everything is committed, then stops. Starting other kinds of sessions is unaffected.

## [0.20.5] - 2026-11-28

### Changed

- The product is named AIDEMD (AIDE stays the methodology's name). The README opening says so, and the MCP Registry entry now carries the title AIDEMD and the Expo mascot as its icon.
- The repository has a security policy (report privately through GitHub or security@aidemd.dev) and a contributing guide.

## [0.20.4] - 2026-11-28

### Changed

- The package now describes itself as an open-source agentic SDLC framework for intent-driven, spec-driven development, with an MCP toolkit, on npm and in the MCP Registry, and the README opens with what the framework holds: the methodology, skills, subagents, the MCP toolkit, the `brain.aide` plugin interface and the observer. npm links to https://aidemd.dev, gains the `mcp-server`, `agentic-sdlc`, `spec-driven-development` and `intent-driven-development` keywords, and the registry entry now carries a title, the website and the `npx` runtime hint.
- The README's Tools section now lists all 14 tools, each with its one-line description and a link to its full reference page on aidemd.dev. It used to document 11 tools by hand. The list is generated from the tool reference pages, so it can't fall behind. The Features list now names the framework's parts, each linking its aidemd.dev page, and links the Learn pages.

## [0.20.3] - 2026-11-27

### Changed

- The package's author and copyright holder are now Lowmeadow LLC, and the `@aidemd-mcp` npm scope is published from the `aidemd` account. The license is still MIT, and how you install the package is unchanged.

## [0.20.2] - 2026-11-27

### Fixed

- In the observer's Details pane, a checkbox step's text wraps as one line of text again instead of breaking apart at each code span (`Cre` / `ate`), and the sub-bullets and paragraphs nested under a checkbox step line up with its text, not with the box.

## [0.20.1] - 2026-11-27

### Fixed

- The observer's Details pane and task notes now draw nested lists nested. A sub-bullet sits under its item, not beside it, and a line indented under an item after its sub-list stays in that item, not glued onto the last sub-bullet. Code blocks no longer wrap, so a plan's Project Structure tree keeps its columns; a block too wide for the pane scrolls sideways on its own, with its height capped so the scrollbar stays in view.

## [0.20.0] - 2026-11-26

### Changed

- AIDE's Claude Code hooks now live only in each machine's uncommitted `.claude/settings.local.json`, never in the shared `.claude/settings.json`, so no machine-specific path is ever committed and each developer's own `/aide` boot installs theirs. Each hook runs this machine's installed server directly (`node "<install>/dist/index.js" hook`) instead of the npm command shim, which cost about half a second per call under Git Bash on Windows, and the session-end hook gets a 10-second budget so closing or archiving a session no longer cuts it off before it records the end. `aide_init` and `/aide:upgrade` write the local file, remove AIDE's old entries from the shared file (every other entry stays byte-identical), and add `.claude/settings.local.json` to `.gitignore` when git doesn't already ignore it. A malformed settings file stops the hooks category with nothing written; without a global install it reports the install command first. `aidemd-mcp init` applies the hooks as one unit, or leaves them for `/aide:upgrade` when any file would be changed rather than created.
- A session whose end hook never ran is no longer stuck open: when its Claude transcript ends in Claude Code's closing record for that session, the observer counts it as closed without reporting its end. It no longer halts the next session, the page shows it as "Closed without reporting its end", and the next start marks it ended.
- Ended sessions can be resumed. A conversation is recognized by its Claude session id across processes, so a resumed conversation keeps its earlier sessions. Its next report is recorded and flagged `; previously ended: run aide_observer_start before anything else`; `aide_observer_start` then answers `REOPENED` when it is still the project's most recent session and nothing else is open, `HALT` when another session is open, or `STOPPED` (a hard stop, continue in a new session) when a newer session has worked the project since or another session ended it with the user's approval. Reports from ended sessions are no longer refused: `refused: session ended` is gone.
- The Claude Code hook starts faster: it no longer loads `zod`. The hook's input and the presence, ended-mark and observer records it reads are checked by small built-in validators with the same rules, and a test fails if anything the hook loads imports `zod` again. Each hook call costs about 105–135 ms over bare Node, down from about 195–225 ms.
- `aide_observer_end_session` on a session whose transcript shows it closed records it as closed by its transcript and answers `already ended`; it also refuses an earlier session of the caller's own conversation.
- [migration] AIDE's Claude Code hooks move from `.claude/settings.json` to `.claude/settings.local.json`.
  - Detect: `.claude/settings.json` holds an AIDE hook command (`aidemd-mcp hook`, an `npx … @aidemd-mcp/server … hook` form, or `node "…/@aidemd-mcp/server/…" hook`) under any hook event, or `aide_info` lists `hooks` in `outdated`. A project whose shared file holds only the user's own hooks does not match.
  - Migrate: run `/aide:upgrade` and apply the `hooks` category. The tool writes the local file, removes only AIDE's entries from the shared file and adds the `.gitignore` line; never edit the settings by hand. If the local file is already tracked by git, tell the user to run `git rm --cached .claude/settings.local.json`.
  - Confirm: once, as a batch.

## [0.19.1] - 2026-11-26

### Fixed

- Five relative links in the shipped `/aide:fix`, `/aide:plan` and `/aide:qa` commands and the `aide` skill went one folder too shallow (`../../.aide/docs/…`), so they pointed at a `.claude/.aide/docs/…` that doesn't exist. They now resolve, and a test fails whenever a relative link in the shipped commands, agents, skills, methodology docs or reference pages points at a missing file.

## [0.19.0] - 2026-11-26

### Added

- A tool and hook reference ships with the package and installs into every project at `.aide/reference/`: `tools/` has one page per MCP tool and `hooks/` one page per Claude Code hook event AIDE listens to, each with an `index.md` table of contents. Every page has `name` and `description` frontmatter and one heading, so a docs site can render it. `aide_init` and `aide_upgrade` handle it as its own `reference` category, separate from the methodology docs (in the init wizard right after methodology), and `versions.json` tracks each page, so `aide_info` reports stale pages.

### Changed

- The `aide-architect` and `aide-auditor` agents treat the coding playbook as winning over the code around the work: a rule broken by neighbouring modules is still the rule. New code follows it, and the architect lists the existing violations as **Convention drift found** instead of copying them for consistency. Only a convention the project itself declares, in its instructions file or its linter or formatter config, overrides a playbook entry.
- On a HALT, the `aide-observer` skill now checks each open session's real state before telling the user about it: it finds the session's Claude session id (from the HALT line or the project's presence records) and checks with the host whether that session is still running, then reports it as running, closed without reporting its end, or not verifiable. A HALT alone is no longer reported as a session that is still active.

## [0.18.0] - 2026-11-26

### Added

- The brain config (`.aide/config/brain.aide`) takes an optional `kanban` field telling the observer where the project's kanban boards live on disk: `source: folder` and an absolute `path` to the kanban folder, with each project's board at `<path>/<kanban tag>`. The bundled template ships it with an empty `path`, and `/aide:brain config` fills it from the vault path during wiring. Brains that don't store their board as plain folders leave it out.
- `aidemd-mcp view --kanban <path>` overrides the kanban folder for the project it is run from.
- [migration] Brain configs declare where the observer reads the kanban board.
  - Detect: `.aide/config/brain.aide` launches the bundled Obsidian brain (`mcpvault`) and its frontmatter has no `kanban:` field, or `kanban.path` is empty. A config for any other backend never matches: it leaves the field out on purpose.
  - Migrate: run `/aide:brain config`. Accept its offer to bring the outdated `config` section up to date first (the new wording carries the board-location step), then accept its offer to fill `kanban.path` (the vault path plus `kanban`), which it writes on the user's yes. Never write the field by hand.
  - Confirm: per file. Offer the suggested folder and let the user pick another one or "Not now".

### Changed

- The observer finds a project's board from the `kanban` field of the project's own brain config instead of from the brain folder the agent reports at session start, so the board shows up whether or not the agent knew the brain's location. When it can't show the board, it says why: no `kanban` field (run `/aide:brain config`), an unreadable brain config, a source it can't read, or a missing folder. `session_started` no longer needs a `brainPath`.

### Deprecated

- `aidemd-mcp view --brain <path>` still works as `--kanban <path>/kanban`, and prints a deprecation notice.

## [0.17.1] - 2026-11-25

### Fixed

- `/aide` boot now notices a project that is missing the Claude Code hooks, or has an older form of them, and offers `/aide:upgrade`. Before, `aide_info` judged only the version-tracked files, so a project upgraded to 0.17.0 was told it was up to date and never got the hooks the observer uses to tell whether a session is alive. `aide_info`'s `outdated` list now carries a `hooks` entry in that case, judged exactly as `aide_upgrade` judges it, even in a project with no `.aide/versions.json`.

## [0.17.0] - 2026-11-25

### Added
- The observer is the single source of truth for which agent session is working in a project, and a project has at most one open session at a time. `aide_observer_start` checks for another open session of the project and answers `HALT`, naming it: its id (or `claude:<id>` for a Claude session that never reported), whether it is working or waiting on you, how long it has been quiet ("maybe stuck" past 15 minutes), its last activity, pipeline and phase. Nothing proceeds until you approve ending that session or close the new one.
- `aide_observer_end_session` ends another open session of the project on your approval. It only marks the session ended: it deletes no log, presence or project file, the ended session's further reports are refused, and it never ends the caller's own session.
- Session liveness from Claude Code hooks. `aidemd-mcp hook`, called by Claude Code on session start, each prompt and tool call, the agent stopping and session end, records each session as working, waiting on you or ended, in per-user storage outside the project, and pings the observer so the page updates live. It prints nothing and never fails or blocks the agent. A session that has been quiet for 15 minutes shows as "quiet, maybe stuck" and is never ended on its own.
- A `hooks` category for `aide_init`, `aidemd-mcp init` and `aide_upgrade`: for a Claude Code project it adds AIDE's own hook entries to `.claude/settings.json`, leaving every other byte as it was (comments, your own hooks, other settings), and never adds them twice. `aidemd-mcp init` writes them only into a settings file it creates; an existing one is merged by `/aide:upgrade` with your consent.
- Pipelines in the observer. A pipeline is one feature flow run by `/aide`, from the stage it starts at to completion or abandonment, named by its kanban task. New reports `pipeline_started`, `pipeline_finished` and `phase_skipped` (every skipped stage, with its reason), and every phase, gate, plan-step and QA report names its pipeline. The live session's rail shows its current pipeline, each stage done, skipped, running or pending; a later session that resumes the pipeline shows the stages earlier sessions finished as done. Work by hand outside a pipeline shows as "Working outside the pipeline". Older logs still read.
- The `aide-observer` skill, the seventh shipped skill: it opens the observer session (session start, the user's request, start, HALT and BLOCKED handling, the link) and holds every observer reporting rule. `/aide` runs it before the `aide` skill.
- [migration] Claude Code projects get AIDE's hook entries.
  - Detect: a Claude Code project whose `.claude/settings.json` is missing, or lacks an AIDE hook entry (command `aidemd-mcp hook`) for any of SessionStart, UserPromptSubmit, PostToolUse, Stop or SessionEnd.
  - Migrate: `aide_upgrade` with `category: "hooks"` merges the missing entries, every other byte unchanged; a malformed settings file is reported and never written.
  - Confirm: once, as a batch.
- The observer's Details column and bottom drawer can be resized. Drag the grip on the column's left edge or on the open drawer's top edge, or focus it and use the arrow keys (Shift for bigger steps). Double-click or press Enter to go back to the default. Each size is remembered in your browser. The column always leaves room for the tree; the drawer always leaves the top of both columns in view.

### Changed
- On Windows, AIDE's per-user files (observer record and token, session logs, presence, ended marks) live in `%USERPROFILE%\.aidemd` instead of `%LOCALAPPDATA%\aidemd`. `AIDEMD_HOME`, when set to an absolute path, overrides the per-user folder on every OS. macOS and Linux keep their folders.
- [migration] AIDE's per-user files move out of `%LOCALAPPDATA%\aidemd` on Windows.
  - Detect: on Windows, an `aidemd` folder under the session's `%LOCALAPPDATA%` that still holds project folders (`<name>-<6 hex>`); inside the Claude desktop app that is its redirected `Packages\Claude_*\LocalCache\Local\aidemd` copy.
  - Migrate: nothing to run by hand; the first `aide_observer_start` of the new version moves the logs, archive, presence and ended marks into `%USERPROFILE%\.aidemd`, deletes the old observer record and token, and retries anything it had to leave on later starts. Never copy the files by hand.
  - Confirm: once, as a batch.
- The observer is mandatory. `aide_observer_start` falls back through a port list (`AIDE_OBSERVER_PORT` first if set, then 24680 to 24689) and records the port it took; a replacing observer reuses the old port when it is free. If it can start on no port it answers `BLOCKED`, naming every port tried, and nothing proceeds; an observer that goes down mid-session and cannot be restarted blocks the same way. A report that only misses a running observer still never blocks.
- Session liveness is judged from hook presence, ended marks and last activity (the newest of the hook time, the Claude transcript's last write and the newest report). The 30-minute "no recent event" rule is gone. Sessions from hosts without hooks, and sessions recorded before this change, stay open until you end them.
- `aidemd-mcp view` uses the same port list. When the port it asked for is taken it starts on the next free one and says so (`Port <requested> was not used; the observer is on port <actual>.`); it exits 1 only when no port on the list can be bound. `--help` describes the list.
- `aide_observer_end_session` replies `not ended (<reason>)` when the ended mark cannot be written; the HALT stands until it is ended.
- The hook rewrites a session's presence, and pings the observer, only when the session's state, link or transcript changes or the record is 30 seconds old, so a run of tool calls costs one write and one ping per 30 seconds.
- Every `aide_observer_event` reply ends with `[observer-session <id>]`, and a report for an ended session is refused with `refused: session ended`.
- The `aide-architect` agent lists every caller and test of a shared function whose contract a plan changes, and plans their change in the same feature, instead of calling a caller unchanged without reading it.
- The `/aide` command is a router: it invokes the `aide-observer` skill, then the `aide` skill. The `aide` skill no longer carries any observer text.
- The observer page shows each session as Working, Waiting on you, Quiet N min · maybe stuck or Ended, names the pipeline on the status row and on Home, and shows history rows for pipeline starts, finishes and skipped stages. An ended session shows no rail.
- The observer's bottom drawer (History, Sessions, Board) spans the full page width, under both the tree and the Details column. Opening it pushes both columns up, so a wide Details column no longer crowds its tabs.
- The observer page's bottom drawer uses the class `av-drawer-bottom` (was `av-histdrawer`), matching its name on the page.

### Removed
- The `Observer: off` line in the instructions file. The observer can no longer be switched off for a project; a user can still ask a single session not to report.
- [migration] The `Observer: off` instructions-file line is retired.
  - Detect: the project's instructions file (`CLAUDE.md`, `AGENTS.md` or its framework's equivalent) has a line reading `Observer: off`.
  - Migrate: the `aide-upgrader` deletes that one line and changes no other byte (its one named hand edit); tell the user the observer is now always on and the single source of truth for sessions.
  - Confirm: per file.

### Fixed
- Sessions started from the Claude desktop app and from a terminal now share one observer, one history and one open-session check. The desktop app is a packaged Windows app, so AIDE's writes to `%LOCALAPPDATA%` from inside it were silently redirected to a private copy the terminal never saw.
- The MCP handshake reports the package's real name and version. It had said `0.2.0` since early releases, so MCP clients showed the wrong version; `aide_info` was always right.
- `/aide` reports the task a session takes up to the observer as `picked`, even when it is already In Progress and nothing moves. Before, a resumed In Progress task was never reported, so the observer never showed which task the session was working on. The `aide-observer` skill's reporting table and the `aide_observer_event` description say so.
- The observer's Details pane renders `.aide` markdown properly. Pipe tables show as tables, keeping each column's alignment. Inline code shows as code. Section headings no longer keep their `## ` prefix. Long lines (a wide folder tree, a long path) wrap, so the pane never scrolls sideways behind a scrollbar you could only reach at the bottom. A table too wide for the pane scrolls on its own.

## [0.16.1] - 2026-11-24

### Fixed
- The observer's file route refuses a path that climbs out of the project with backslashes (`..\x`) on every platform, not only on Windows. 0.16.0 never reached npm because this check failed its release build; 0.16.1 ships everything listed under 0.16.0.

## [0.16.0] - 2026-11-24

### Added
- The observer: a local, read-only web view of the AIDE pipeline. One observer per machine serves every project: its home lists every project, and each project opens its own page. It runs on 127.0.0.1, port 24680 unless you set `AIDE_OBSERVER_PORT`; `aidemd-mcp view [--port <n>] [--brain <path>]` starts it from a terminal and prints a link to that project's newest session. Project data, files, the board and the live stream need the access token in the link; a session's view never serves a file from outside its own project, and a mistyped or expired link opens a calm "link no longer valid" page. For each session it provides every AIDE file in the intent tree with its status and progress, what is running now (phase, module, agent, elapsed time, build step, QA/Fix round), the file awaiting your approval (opened for you), a phase rail, the session record, the kanban board, and a history of each session. New events are pushed over a live stream the moment they arrive. Ended sessions are archived first, and archived sessions can be restored or deleted for good; that is its only control. **Home** lists your projects, starred ones (★, saved in your browser) in their own section above the rest. Each row shows what its live session is doing (phase and step with elapsed time, waiting on you, or no phase running) and its current task, expands to the task (status, priority and type chips, the note's sections one at a time) and its phase rail, and has an Open project button. Projects order by activity (waiting, then running, then newest event; remembered across reloads and re-sorted calmly) or by your own dragged order. Anything waiting on you shows in a floating "N waiting" button. **The project page** (`/p/<project>/s/<session>`) is a fixed frame: a header with a Projects button, one 64px status row (the amber "Waiting on you" banner with an Open button for the file, or a quieter running/fix bar with phase, step, agent, module, elapsed time and progress), the intent tree (search, a Filters menu for open work, misaligned, has plan and has todo; it starts collapsed, and every `.aide` file is a chip that opens it), a Details column you can collapse to a side tab, a bottom drawer with History, Sessions and Board, and a phase-rail footer. Details shows a module's `.aide` files as accordion rows, each with every frontmatter field and every `##` section (the root also shows `session.aide`), and a task with its chips and full note. History has its own session picker and order switch; picking a session changes only History, the rail and the status row. The open item is in the link (`?item=…`), so you can share or bookmark it. On a phone the page keeps tabs and a full-screen detail view.
- Two MCP tools for the observer. `aide_observer_start` (no arguments) starts the observer, or reuses the one already running, and returns the link to the calling session's view; a busy port is named and never swapped for another. When the running observer is an older AIDE version, it is asked to shut down and replaced on the same port with no event lost; one that does not shut down is left running and named. `aide_observer_event` records one pipeline action: it is written first to a per-session log in per-user app data (never inside the project), then sent to a running observer. Reporting is best effort and never stops or changes the pipeline.
- `/aide` boot opens an observer session (Step 6): it reports the session start and the user's request, then starts the observer unless the instructions file says `Observer: off`. The orchestrator reports each action as it happens.

### Changed
- The intent-tree explorer moved to `src/cli/tree/`; `aidemd-mcp` subcommands (`init`, `sync`, `view`) go through one dispatcher that loads only the command asked for, so no command starts the MCP server. New installs get a launcher that runs the explorer from its new location; launchers already installed in projects keep working unchanged, because the old entry still opens the explorer.

## [0.15.0] - 2026-10-28

### Changed
- Setup installs the aide server globally and wires it by its global command. `npx … init` runs `npm i -g @aidemd-mcp/server` before writing anything and writes the aide entry as `aidemd-mcp`; if the install fails it says so, writes nothing and exits non-zero. `aide_init` prescribes the same entry and reports the install command for the agent to run first. Launches through npx timed out at session start on Windows, where npx contacts the registry on every start and two servers cold-starting together could miss Claude Code's 30-second connect window.
- The bundled brain template's launcher runs the brain server's global command (`mcpvault <brain path>`). `/aide:brain config` installs the brain package globally before wiring it; setup installs nothing for the brain.
- `aide_upgrade` treats an npx-launched aide entry as out of date and reports `globalSwitch` for it. After the agent installs the package globally, `category: "mcp"` rewrites only that entry's command and args to the global command, under the key it already uses, and refuses while the package is not installed. The brain category's `brainChange: "launcher"` moves an npx brain launcher to the global command the same way, and `legacyLauncher` reasons gain `npx-launch`. Moving a pin with `targetVersion` is unchanged; it remains the one-time path for a project pinned to an older version.

### Fixed
- An agent driving `aide_init` could merge the global aide entry without installing the package first, because the install step lived only in the tool's long description. A would-create aide MCP step whose package is not installed globally now carries its own `instructions`: run the install command before merging, and on failure do not merge. `aide_upgrade`'s missing-entry result carries the same instructions.

### Removed
- The launch-mode choice: `init --mode`, its prompt, and `aide_init`'s `aideMode` and `brainMode` inputs.

- [migration] The aide MCP entry and the brain launcher run their global commands instead of npx.
  - Detect: `.mcp.json`'s aide entry (under `aide` or `aidemd-mcp`) launches `npx` (directly or through `cmd /c`), or `.aide/config/brain.aide`'s `mcpServerConfig` launches `npx … @bitbonsai/mcpvault`.
  - Migrate: for the aide entry, run `npm i -g @aidemd-mcp/server`, then `aide_upgrade({ category: "mcp" })`, which rewrites the entry. For the brain launcher, run `/aide:brain config`: it installs `@bitbonsai/mcpvault` globally, applies `brainChange: "launcher"`, then syncs. Never a hand edit. One yes covers both entries; tell the user npx launches time out at session start. A failed install leaves that entry as it is. Ask for a new session afterwards.
  - Confirm: once, as a batch

## [0.14.0] - 2026-10-26

### Added
- `aide_upgrade` takes an optional `targetVersion` (an exact published `x.y.z`). With it, the `mcp` step judges a project's npx-launched aide entry by its version pin alone and reports the move as `pinMove: { from, to }`; with `category: "mcp"` the tool moves the pin itself, changing only the version inside the package argument and leaving the command form, flags, other servers, formatting and line endings byte-identical. It never moves a pin backwards, never touches a global entry, and refuses without writing when the pin changed since it was checked or the config cannot be edited safely. Without `targetVersion`, nothing changes.

### Changed
- `/aide` boot now upgrades the server before the project's files, one step per session. When `aide_info` reports the server behind, boot shows the version count and up to three highlights and offers the upgrade: a global install runs `npm i -g`; an npx-launched project first downloads the new version into the npx cache and, only if that works, has `aide_upgrade` move its pin. After a server upgrade, and after any `/aide:upgrade` that changed something, boot asks for a new session before doing more work, so the agent never runs on a mix of old and new docs, skills and agents.
- `aide_info`'s version notice (`behind`) now covers every launch: a global install, or npx pinned or unpinned. It compares the running server's version against the latest published one and says which launch it is (`launch`), how many releases behind (`versionsBehind`), and up to three one-line `highlights` of what those releases added or fixed, read from the published changelog. Artifact staleness (`outdated`) is still judged only against the version the project runs, so files that match a pinned version are never reported outdated just because a newer release exists. An offline or failed check stays silent and never gates the pipeline.

### Fixed
- A project whose `.mcp.json` pins the aide server was never told a newer version existed: the version notice fired only for a global install, and the artifact check compared the project's files against the old pinned server's own manifest, so both stayed empty.
- `/aide:brain config` skips a seeded brain file that already has the new section's text, instead of treating it as edited and asking the user about a file that is already up to date.

## [0.13.1] - 2026-10-26

### Changed
- The bundled brain template's kanban index (the `kanban-index` section) says a task slug is never cut off at the 60-character limit: a too-long title gets a shorter whole-word slug that still says what the task is, and the title keeps its full wording. Brain configs with the previous wording are offered the new text through `/aide:brain config`, never overwritten.
- `/aide:brain config` now carries a replaced seed section through to the brain: after the user accepts a new section in `brain.aide`, it offers to update the seeded brain file agents actually read (for example `kanban/kanban.md`). A file the user never edited is offered as a plain update; an edited file is shown side by side and kept unless the user says replace. Before, only the config changed and the brain file kept the old text.
- [migration] The `kanban-index` brain section and its seeded brain file gain the never-truncate slug rule.
  - Detect: `aide_info` reports `kanban-index` in `brainMigration.staleSections` (the config's kanban-index section matches an earlier template version).
  - Migrate: run `/aide:brain config`; its outdated-sections step previews and applies the new section through `aide_upgrade({ category: "brain", brainChange: "kanban-index" })`, then offers to update the brain file at that section's seed path (`kanban/kanban.md` for the bundled template).
  - Confirm: per file — the section and the brain file each need the user's yes, showing before and after; an edited section is never offered, and an edited file is kept unless the user says replace.

### Fixed
- Implementors could silently skip a plan step's playbook entries. Plans wrote `Read:` entries in a shape the brain's read tool did not accept (no file extension, a section anchor glued on), so the first read failed and the implementor fell back on the surrounding code's style. Now the architect and auditor write each entry as the exact address they loaded it with, copied from their own successful read, whatever the brain backend; a section is named in words, not as an anchor. The implementor passes addresses through unchanged, finds an entry that will not load through the brain's navigation or stops, never substitutes nearby code, and reports every entry as loaded or not loaded. The orchestrator checks that report after each step and re-runs a step whose entries were not loaded.

## [0.13.0] - 2026-10-26

### Added
- `aide_validate` reports `plan-without-spec`: a `plan.aide` with no intent spec (`.aide` or `intent.aide`) beside it. The fix is to write the folder's spec, never to delete the plan.

### Changed
- No code without a plan, and no plan without an intent spec. `aide_scaffold` refuses to create a `plan.aide` in a folder that holds no intent spec, creating nothing and naming the missing spec; a `research.aide` alone does not count. A project-root plan goes in `.aide/`, beside `.aide/intent.aide`.
- Specs go on any module that gets its own plan, not only on orchestrators: a shared types folder, a shared-helpers folder or a single-file module gets one (frontmatter only is enough); helper folders inside a module still don't. `aide-spec.md`, `plan-aide.md`, the architect, `/aide:plan` and the `/aide` skill say so, and the architect hands back any module it needs that has no spec instead of planning it.
- A spec is orphaned only when its folder and subfolders hold no code: anything but AIDE files, Markdown and dot-files counts, in any language, and dot-folders and build or dependency folders are skipped. The project root intent spec is never orphaned, and whether a plan is present never decides it. `aide_validate` and `aide_discover` share the rule. Before, any spec in a folder without an `index.ts` or `index.js` was flagged.

### Fixed
- The `aide_scaffold` plan template no longer writes a `description:` field, which `plan-aide.md` does not allow.

## [0.12.1] - 2026-10-25

### Added
- Structure gate in the `/aide` pipeline: before any intent spec is written below the project root — in a project with no code yet, or for a module whose folder does not exist and that no approved tree places — the `aide-architect` proposes the project folder tree in a new structure mode, and no spec below the root is written until the user approves it. Structure mode writes no file; the orchestrator records the approved tree in `session.aide`, and later plans must fit inside it. The spec writer no longer picks a folder the tree has not settled.

### Changed
- The `aide-maintainer` agent shows worked `aide_frontmatter` and `aide_cleanup` calls up front, so it no longer calls either tool without `path` first.
- The spec writer and `/aide:spec` leave the filename to `aide_scaffold` instead of choosing it, and `aide-spec.md` now says the spec writer creates the root intent spec with `aide_scaffold` on the first `/aide` run (it had said `aide_init` does).

### Fixed
- `aide_scaffold` wrote the project root intent spec as `.aide/.aide`, which `aide_discover` never reads as the root, so every module's chain of parent specs lost its top. It now always writes `.aide/intent.aide`, for directory `".aide"` or `"."`.
- `aide_scaffold` counted the project's `.aide/` folder as a spec file. With directory `"."`, type `research` or `both` renamed the whole folder to `intent.aide/` (methodology docs, session record and config inside), and type `intent` falsely reported a skip. Every release from 0.3.1 had it. Scaffold now counts only files, and `"."` means the project's `.aide` folder. A project already hit has an `intent.aide/` folder at its root and no `.aide/`; rename the folder back to `.aide/`.
- [migration] The project root intent spec is `.aide/intent.aide`, never `.aide/.aide`.
  - Detect: a project with a `.aide/.aide` file and no `.aide/intent.aide`.
  - Migrate: call `aide_scaffold({ directory: ".aide", type: "intent" })`, which renames the file to `.aide/intent.aide` and keeps its content.
  - Confirm: once, as a batch.

## [0.12.0] - 2026-10-25

### Added
- `aide_frontmatter` tool: reads or changes one governed frontmatter value of an AIDE file and leaves every other byte as it was. It enforces each value's allowed moves and never decides when a value changes.
- `aide_scaffold` type `session`: writes the project's session record at `.aide/session.aide` as an empty placeholder. It is the placeholder's single source.
- `aide-upgrader` agent: run at the end of every `/aide:upgrade`, it finds project files still on an older format from this changelog's `[migration]` entries, suggests values with evidence from checkboxes and git history, and applies only what the user approves.
- `CHANGELOG.md`, installed into every project as `.aide/docs/changelog.md`.
- `aide_discover` shows a plan's or todo list's status inline, e.g. `[plan: approved]`.
- `aide_validate` warns on intent specs whose alignment is missing or not a known value.

### Changed
- [migration] Intent specs record their review state as `alignment` (`unreviewed`, `aligned`, `misaligned`) instead of `status`.
  - Detect: an intent spec (`.aide`, `intent.aide`) whose frontmatter has a top-level `status:` line and no `alignment:` line, or neither.
  - Migrate: with `aide_frontmatter` set `alignment` to the spec's existing `status` value, which renames the field; a spec with neither gets `unreviewed`.
  - Confirm: once, as a batch.
- [migration] Plans, briefs and todo lists record a lifecycle `status`: `proposed` → `approved` → `completed`, or `abandoned`.
  - Detect: a `plan.aide`, `brief.aide` or `todo.aide` whose frontmatter has no top-level `status:` line.
  - Migrate: set `status` with `aide_frontmatter`. Suggest `completed` when every item is checked, `approved` when the work it describes has started (its named files committed since it was written), otherwise `proposed`. A brief takes its plan's value.
  - Confirm: per file, offering the suggestion with its evidence (checkboxes, git history, a `todo.aide` beside it).
- The session record always exists. `aide_init` and the `/aide` boot create it through `aide_scaffold`, and every handoff is an update that writes whatever is known, with or without a task.
- `aide_scaffold` never overwrites an existing file of any type; replacing a file means removing it with `aide_cleanup` first. New intent specs start `unreviewed`, new plans and todo lists `proposed`.
- `aide_cleanup` removes a plan, todo list or brief only when it is `completed` (every item re-checked) or `abandoned`, or has no status and every item checked. Anything still `proposed` or `approved` is refused, and an abandoned plan takes its brief with it.
- Builds start only on an `approved` plan (and brief); the fix loop starts only on an `approved` todo list, which the orchestrator approves itself after triage. QA's fix loop runs without the user and routes each finding by its misalignment tag.
- Editing a spec resets its alignment to `unreviewed`; only the aligner sets `aligned`.
- `aide_discover`'s project map reads only the head of each file.
- `init` runs only when the CLI is invoked; importing its module no longer starts an install.

### Removed
- `aide_cleanup`'s `allowEmptyPlan` option. A plan with no checkboxes that should be removed is marked `abandoned` instead.

### Fixed
- `aide_scaffold` overwrote existing `todo.aide`, `plan.aide`, intent and research files with blank templates.
- A test ran a real `init` in the package's own repo and left an empty `.aide/versions.json` behind, which made every artifact report as outdated there.

## [0.11.1] - 2026-10-10

### Fixed
- `aide_cleanup` removes a fully checked `todo.aide` in a folder with no `plan.aide`, instead of stranding it.

## [0.11.0] - 2026-10-10

### Added
- `aide-brain-author` skill: writes a brain config for any backend, one section at a time with the user.
- `aide_brain` read-only modes: the bundled template, the contract's section list, and a structural check of a config draft.

### Fixed
- The published versions manifest is built from full git history, and the build refuses a shallow clone.

## [0.10.4] - 2026-10-10

### Changed
- `session.aide` is the full session record again, linked to the board, and is kept up to date as the agent works.

## [0.10.3] - 2026-10-10

### Changed
- The `/aide` boot stops and suggests the upgrade when the project is behind.

## [0.10.2] - 2026-10-10

### Changed
- Brain responses are content-free: `aide_init` carries only a brain summary, and sections are read and migrated one at a time.

## [0.10.1] - 2026-10-10

### Changed
- The kanban skill records the project tag once in the instructions file.
- Publishing uses npm trusted publishing only.

## [0.10.0] - 2026-10-10

### Added
- `aide_cleanup` tool: removes a closed module's plan, todo list and brief, with the preconditions enforced in code.
- `kanban-maintainer` board agent and the `kanban` skill; the `/aide` boot checks the board.
- Global install as a first-class launch mode for the `aide` and brain MCP servers.
- Detection of outdated brain config sections and legacy brain launchers.

### Changed
- The kanban board is per-project task folders; the board file seed is gone.
- Synthesize runs when the feature is a pipeline, independent of research.
- The bundled brain template is written for Obsidian, with the kanban guide split into an index and one guide per operation.

## [0.9.0] - 2026-05-21

### Changed
- Session handoff is a dedicated skill; the `/aide:handoff` command is a thin signpost.

## [0.8.0] - 2026-05-21

### Added
- `/aide:handoff` command for `session.aide` writes.

## [0.7.0] - 2026-05-21

### Changed
- `session.aide` writes go through the spec writer; the maintainer only deletes ephemerals.

## [0.6.1] - 2026-05-09

### Fixed
- Install instructions use one canonical npx launcher.

## [0.6.0] - 2026-05-08

### Added
- `aide-maintainer` agent for post-QA cleanup.
- `brief.aide` and `session.aide` methodology docs.
- CI workflow and automatic GitHub Releases.

## [0.5.7] - 2026-05-08

### Changed
- Intent specs default to frontmatter-only navigation stubs, and the strategist became optional.
- The `aide` skill is the source of truth for the orchestrator boot.

## [0.5.4] - 2026-04-28

### Fixed
- Canonical agent verification commands no longer carry a local command prefix.

## [0.5.3] - 2026-04-28

### Changed
- The brain config install was reworked: `init` scaffolds the bundled `brain.aide`, and the methodology prose lost its Obsidian-specific wording.

## [0.5.0] - 2026-04-27

### Added
- `/aide:brain config` and a brain category in `aide_upgrade`.
- A sectioned `brain.aide` schema with installable entry-point seeds.

## [0.4.5] - 2026-04-25

### Changed
- The orchestrator boots sequentially, gated on the brain.

## [0.4.4] - 2026-04-24

### Changed
- Cold-start install through the npx CLI, with runtime recovery.

## [0.4.1] - 2026-04-20

### Added
- `aide_inspect` tool for reading a symbol's documentation and signature.
- `plan.aide` requires a complete Project Structure tree.

## [0.4.0] - 2026-04-19

### Added
- MCP Registry listing.

## [0.3.15] - 2026-04-18

### Added
- `aide_info` boot-time staleness check.
- README badge category in `aide_init` and `aide_upgrade`.
- Publish workflow for npm and the MCP Registry.

## [0.3.9] - 2026-04-17

### Added
- A complete versions manifest generated at build time for every artifact category.

## [0.3.8] - 2026-04-17

### Fixed
- `aide_validate` reports YAML parse errors instead of a misleading missing description.
- Scoped scans no longer report false missing-spec warnings.

## [0.3.5] - 2026-04-15

### Fixed
- Scaffold templates carry frontmatter.

## [0.3.4] - 2026-04-15

### Fixed
- `aide_discover` shows intent descriptions and plan/todo progress.
- The `aide-explorer` agent is installed by `aide_init`.

## [0.3.1] - 2026-04-14

### Added
- First tagged release: the orchestrator boot sequence, the `aide-explorer` agent, the `init` subcommand and the terminal intent-tree explorer.
