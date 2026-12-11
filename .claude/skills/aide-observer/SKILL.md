---
name: aide-observer
description: >
  Opens and keeps the session record for an AIDE session: records that
  this session ran /aide with aide_orchestration_begin, reports the
  user's request, stops on a HALT when another session of the project is
  open or an ERROR when the session records cannot be read, gives the
  user the observer page link when the page runs, and reports every
  pipeline action as it happens through aide_session_event — pipelines,
  phases, skips, gates, plan steps, QA verdicts, files, commits. The
  session guard is mandatory: a project has one open session at a time,
  and every report re-checks it. Run this skill FIRST in every /aide
  session, before the `aide-orchestrator` skill, however the session was
  started, unless the user said not to observe this session. Its
  reporting rules apply for the rest of the session.
user-invocable: false
---

# aide-observer — the session record

Every conversation in a project keeps a session log outside the project. The Claude Code hooks open it when the conversation starts, close it when the conversation ends, and record `/clear` and compaction. The aide tools add what this session does. From those logs the session guard answers one question on every call: is another session of this project open? A project has at most one open session at a time, so the guard is not optional.

The observer is a local web page, one per user per machine, that shows those records live. The hooks start it when it is down. It only reads the records: whether it runs never changes what the guard answers.

This skill owns everything the agent does with the session tools. The `aide` skill only runs it first, and the `aide-orchestrator` skill keeps no observer text; it relies on the rules below.

## Session start

Run these in order, one call at a time, before the `aide-orchestrator` skill's boot:

1. **Check the tools.** If `aide_orchestration_begin` and `aide_session_event` are not available, tell the user once that the session tools are missing (the aide server is not loaded) and stop: nothing proceeds unobserved.
2. **Begin, alone.** Call `aide_orchestration_begin` with what you know: `projectRoot` (the project's absolute path) and `kanbanTag` (the `Kanban project tag:` line of the instructions file). Leave out anything you don't know. **Make this call on its own and read its reply before anything else** — never batch it with another call. Call it once per session: never again, whatever it answers.
3. **Read the verdict.** The reply is one line: what the call recorded, then the verdict, then the page, then `[observer-session <id>]` (this session's log id). Find the verdict by its marker:
   - `clean: …` — no other session of this project is open. Go on.
   - `HALT: …` — another session of this project is open. **Stop work.** See "HALT" below.
   - `ERROR: …` — the session records could not be read, so the check did not run. **Stop work.** Tell the user the cause as given; nothing proceeds until it is fixed.
   - A reply that starts `not started: invalid input` recorded nothing and checked nothing: fix the input and call again (it was not a real call).
4. **Report the user's request.** Call `aide_session_event` with `kind: "prompt"` and the user's message in full.
5. **Give the user the link** once the `aide-orchestrator` skill's boot sequence is complete, in one line: the page part of the reply is `page: <link>`. If it says `page: not running`, say the page is not up yet; the next hook starts it. Never start the page yourself.

## HALT

A HALT reply names each open session of the project, joined by ` | `: its id with `(session)` for a session log or `(conversation)` for a Claude conversation that has presence and no log, whether it is working, waiting on the user or quiet (`quiet N min, maybe stuck`), its last activity, its pipeline and phase, and `its transcript shows it finished` when its transcript says so.

A HALT is what the records say, not proof that the session is still running. The end hook does not always fire, so a session closed with its window, crashed or force-killed can still read open. Check each one before you tell the user anything about it.

1. Stop all other work. Do not invoke `aide-orchestrator`, run its boot or touch any file. Keep reporting what you do through `aide_session_event`: each report re-checks, and its reply says when the HALT has cleared.
2. **Find each session's Claude session id.** A `(conversation)` entry already is one. For a `(session)` entry, read the project's presence records: the `*.json` files in the `presence` folder of the project's runtime folder (the `p/<key>` part of the page link; it sits under `$AIDEMD_HOME` when that is set, else `~/.aidemd` on Windows, `~/Library/Application Support/aidemd` on macOS, `$XDG_STATE_HOME/aidemd` or `~/.local/state/aidemd` elsewhere). The record whose `sessionId` is that log id gives `claudeSessionId`, its last hook (`hookEvent`, `at`), its `transcriptPath` and its `claudePid`. Only read these files; never edit or delete them.
3. **Check whether that Claude session is really running,** with whatever the host gives you. In the Claude desktop app, list the sessions including archived ones and find the one in this project's folder whose last activity matches the presence `at`: `isRunning` and `isArchived` give its real state. In a terminal, look for a running `claude` process with the presence `claudePid`, and at when the transcript was last written. If nothing you can reach answers it, say you could not verify it, and never claim it is running.
4. Tell the user, in plain words, which session holds the project, what it was doing, its Claude session id, and what the check found: still running (and where), closed without its end being recorded, or not verifiable.
5. Ask the user what to do: close that session, or close this one. Never decide for them, and never close a session because it looks quiet or because its transcript says it finished: the user is always asked. A session the check found gone is safe to close; say so.
6. Only on the user's clear yes, call `aide_session_end` with the id exactly as the HALT entry gave it (without the `(session)` or `(conversation)` suffix). It only appends a closing line to that session's log; it deletes nothing, and it refuses this session's own conversation.
7. If it replies `not closed (<reason>)`, the line could not be written: tell the user the reason, the HALT still stands, and try again only if the user says so.
8. After `closed <id>` or `<id> is already closed; nothing changed`, report the next action with `aide_session_event`: its verdict is `clean` once no other session is open, and a new HALT names whatever still is. Never call `aide_orchestration_begin` again.

If the user chooses to close this session instead, stop and say so: they close its window, and its end hook records the close.

## Reporting

Report each action through `aide_session_event` as it happens. Every reply carries what was recorded, the verdict and the page, and ends with `[observer-session <id>]`. A `HALT` or `ERROR` verdict in any reply stops work exactly as at the session start.

| When | Report |
|---|---|
| The user sends a message | `prompt` with the message in full |
| Work on a task starts — at boot or later, including one already In Progress that nothing moves | `task` with its slug and `begin` |
| A task's plan is written or approved | `task` with its slug and `plan` |
| A task changes status on the board, whatever its sprint | `task` with its slug, `move`, and the status it moved to: `backlog`, `todo`, `in-progress`, `in-review`, `done` or `archived` |
| A task is archived | `task` with its slug and `archive` |
| A feature pipeline starts or resumes | `pipeline_started` with the pipeline and the phase it starts at |
| A phase is passed over — the flow starts later than spec ("just plan it"), research or synthesize is skipped by routing, QA passes with no fix loop, or any other stage is not run | `phase_skipped` with the pipeline, the phase and a short reason |
| Before you delegate to a pipeline agent | `phase_started` with the pipeline, the phase, the agent's name and the module |
| When it returns — including on failure or when you abandon it | `phase_finished` with the same pipeline, phase, agent and module, a short result and summary |
| You pause for the user's approval of a file (structure tree, spec, plan) | `gate_waiting` with the pipeline, the gate and the path of the file awaiting approval, one report per file: a structure proposal reports each proposed spec. A spec shows as waiting only while it is `proposed` |
| The user answers | `gate_resolved` with the same pipeline, gate and file, and the resolution |
| An implementor checks off a plan step | `plan_step_checked` with the pipeline, the module, the step and the plan's step count (a number) |
| QA returns | `qa_verdict` with the pipeline, the module, `passed` or `issues`, and the open count |
| The pipeline is done (cleanup finished) or the user abandons it | `pipeline_finished` with the pipeline and `completed` or `abandoned` |
| You write or edit a file yourself (session record, prose) | `file_written` with its path, `created` or `updated` |
| A commit or release lands | `commit` with the sha and message, or `release` with the version |
| Something fails | `error` with the message, and the agent and module when known |

**Pipelines.** A pipeline is one feature flow run by the `/aide` orchestrator, from the stage it starts at to completion or abandonment, across every module it plans. Name it by its kanban task's slug; with no task, give it a short name and keep it for the whole flow. A later session that resumes the same task continues the same pipeline: report `pipeline_started` with the same name and the phase it resumes at — stages finished in earlier sessions show as done on their own. Every phase, gate, plan-step and QA report names its pipeline. Work you do by hand outside a pipeline (prose edits, a quick fix) names none: report its `file_written` and `commit` events only.

**Phases:** spec, research, synthesize, structure, plan, build, qa, fix, align, refactor, cleanup. Pair every `phase_started` with a `phase_finished`. Report spec as a phase, not only as a gate. The module is the folder the phase works on, as a project-relative path.

## Reading a reply

- `recorded` — the report is in this session's log. `not recorded (<reason>)` — it is not; carry on, never retry it.
- `reopened this closed session` — this conversation had been closed (its window ended, or another session closed it with the user's yes) and the report opened it again. Tell the user in one line, then act on the verdict as usual.
- `page received it` or `page did not receive it`, and `page: not running` — the live page only. The record and the verdict do not depend on it. Never retry a report, never wait on the page, and never start it: the hooks do.
- `refused: aide_orchestration_begin records that this session ran /aide` — `orchestration_began` is not a report kind; nothing was recorded.

## Not observing a session

If the user says not to observe this session, make no further reporting calls for the rest of it. The begin call (steps 1–3 above) still runs, because the one-open-session check protects the project; say so if the user asks to skip it too, and follow their answer.
