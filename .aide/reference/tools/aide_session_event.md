---
name: aide_session_event
description: Records one action of the session in its own log outside the project, re-checks that no other session of the project is open, and shows it live.
---

# aide_session_event

How a session reports what it is doing. Each report is written first to this session's own log, then the one-open-session check runs and the observer page is told. The server stamps the time, session and order; the agent sends only the kind and its fields.

## When to call it

As each action happens: every user message, task changes, pipeline phases, approval gates, plan steps, QA verdicts, files written, commits and errors. The start of `/aide` is not a report: `aide_orchestration_begin` records it.

## Parameters

`kind`, plus that kind's fields:

| Kind | Fields |
|---|---|
| `prompt` | `text`: the user's message in full. |
| `task` | `slug`, `action` (`begin`, `plan`, `move` or `archive`), `title?`, `status` (on a `move` only, and required there: `backlog`, `todo`, `in-progress`, `in-review`, `done` or `archived`) |
| `pipeline_started` | `pipeline`, `phase` it starts or resumes at |
| `pipeline_finished` | `pipeline`, `result` (`completed` or `abandoned`) |
| `phase_skipped` | `pipeline`, `phase`, `reason` |
| `phase_started` | `pipeline`, `phase`, `agent`, `module` |
| `phase_finished` | `pipeline`, `phase`, `agent`, `module`, `result?`, `summary?` |
| `gate_waiting` | `pipeline`, `gate`, `file` awaiting the user's approval |
| `gate_resolved` | `pipeline`, `gate`, `file`, `resolution?` |
| `plan_step_checked` | `pipeline`, `module`, `step`, `total?` (a number) |
| `qa_verdict` | `pipeline`, `module`, `verdict` (`passed` or `issues`), `open?` |
| `file_written` | `path`, `action` (`created` or `updated`) |
| `commit` | `sha`, `message?` |
| `release` | `version` |
| `error` | `message`, `agent?`, `module?` |

A task report records what the session did with one task: `begin` when work on it starts (also one already In Progress), `plan` when its plan is written or approved, `move` for every status change whatever the task's sprint, `archive` when it is archived. One pipeline can serve several tasks, so each task is reported on its own, when its own work changes. Task reports are the session's history; they decide nothing else. A `move` without a status, a status on any other action, or any other action is refused as invalid.

A pipeline is one feature flow, named by its kanban task's slug. Phases are spec, research, synthesize, structure, plan, build, qa, fix, align, refactor and cleanup.

## What it returns

One line, in this order, joined by `; `: what the call recorded, `reopened this closed session` when it did, whether the page received it, the verdict, the page, then `[observer-session <id>]`.

| Part | Replies |
|---|---|
| Recorded | `recorded` · `not recorded (<reason>)` · `not recorded: invalid event (<issues>)` · `refused: aide_orchestration_begin records that this session ran /aide; nothing recorded` · the move refusal · `refused: a folder allow is recorded by aide_allow_path_read itself, never reported; nothing recorded` |
| Reopened | `reopened this closed session`, only when the report brought a closed session back |
| Delivery | `page received it` · `page did not receive it` |
| Verdict | `clean: no other session of this project is open` · `HALT: …` · `ERROR: …`, worded as for [aide_orchestration_begin](./aide_orchestration_begin.md) |
| Page | `page: <link>` · `page: not running` |

## Guarantees

- The check runs on every report, whatever was recorded, so a session learns of a second open session on its next action.
- A report from a closed session is still recorded, and it reopens that session.
- A report never fails or stalls the session: never retry one and never wait on one.
- A folder's move is not a report: `aide_move` records it itself, and a report of one is refused. So is `orchestration_began`. So is `folder_allowed`: a folder allowed for reading is recorded by `aide_allow_path_read` itself.
- The log lives in per-user storage outside the project.
