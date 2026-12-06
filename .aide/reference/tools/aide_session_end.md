---
name: aide_session_end
description: Closes another open session of the project after the user approves, so a HALT can be cleared.
---

# aide_session_end

How a HALT is cleared. It appends a `closed` line to another session's log, naming the session that closed it. It deletes nothing.

## When to call it

Only after a `HALT` named the session, the agent checked that it is really gone, and the user said yes. Never because a session looks quiet or its transcript says it finished: the user is always asked.

## Parameters

| Parameter | Meaning |
|---|---|
| `sessionId` | Required. The id exactly as the HALT entry gave it: a session log id, or the Claude conversation id of a session that never got a log (shown as `<id> (conversation)`), without the suffix. |

## What it returns

One line:

| Reply | Meaning |
|---|---|
| `closed <id>` | The session is closed. The next report answers `clean` once no other session is open. |
| `<id> is already closed; nothing changed` | Its newest status line already says closed. |
| `refused: <id> is this session's own conversation; it closes through its own window` | A session never closes itself this way. |
| `unknown session <id>` | No session of this project has that id. |
| `invalid id: <detail>` | The id is empty or unsafe. |
| `not closed (<detail>)` | The line could not be written; the HALT still stands. |

## Guarantees

- It only appends one `closed` line; no log, presence record or other file is deleted or rewritten.
- A conversation with presence and no log gets a log holding that one `closed` line.
- It refuses the caller's own conversation, however many logs or Claude ids it spans.
- A later report from the closed session is still recorded and reopens it.
