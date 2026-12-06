---
name: aide_orchestration_begin
description: Records that this session ran /aide and checks that no other session of the same project is open.
---

# aide_orchestration_begin

How `/aide` opens its work in a session. It writes one `orchestration_began` line to this conversation's session log, outside the project, then runs the one-open-session check. It starts no process.

## When to call it

Once per session, first, before any other session tool. `/aide` calls it at the start of its boot. Never call it again in the same session, whatever it answered.

## Parameters

| Parameter | Meaning |
|---|---|
| `projectRoot` | Optional. The project's absolute path, shown on the observer page. |
| `kanbanTag` | Optional. The project's kanban tag, shown on the observer page. |

Both are informational. No other field is accepted.

## What it returns

One line, in this order, joined by `; `: what the call recorded, the verdict, the page, then `[observer-session <id>]` (this session's log id).

| Part | Replies |
|---|---|
| Recorded | `orchestration began` · `orchestration already began in this session; nothing recorded` · `not recorded (<reason>)` |
| Verdict | `clean: no other session of this project is open` · `HALT: …` · `ERROR: the session records could not be read (<cause>); the check did not run` |
| Page | `page: <link>` · `page: not running` |

A `HALT` names every other open session of the project, joined by ` | `, each as `<id> (session|conversation): <working | waiting on the user | quiet N min, maybe stuck>, last activity <time | unknown>, pipeline <name | none>, phase <phase | none>`, with `, its transcript shows it finished` when its transcript says so. It says that one of the two sessions must be closed before work continues in either, and not to call this tool again.

Invalid input is neither recorded nor checked: `not started: invalid input (<issues>)`.

## Guarantees

- It writes only to this conversation's own session log, in per-user storage outside the project. Where no session-start hook opened the log, it creates it.
- A second call in the same session records nothing and still runs the check.
- It never closes, reopens or deletes any session, and never starts the observer page: the hooks start it.
- Whether the page runs never changes the verdict.
- A `HALT` only informs: the session stays recorded and open, and closing either session is the user's call, through `aide_session_end`.
