---
name: SessionEnd
description: Fires when a Claude Code session ends; AIDE records the session as ended and closes its conversation's log.
---

# SessionEnd

## When Claude Code sends it

When a session ends: the user exits, the window closes cleanly, or the session is replaced by `/clear` or a resume. Claude Code does not always send it; see [When a hook never runs](./index.md#when-a-hook-never-runs).

## What AIDE records

The session's presence becomes **ended**, with the time. Then the hook writes one `closed` line, closed by its end hook, to the conversation's log, unless the session ended for `/clear` or a resume: the conversation carries on in those cases, so nothing is closed. A conversation already closed gets no second line.

## Effect on the observer

The conversation shows as closed by its end hook and no longer counts in the one-open-session check, so the next session of the project starts clean. If the user comes back to it, its next prompt or tool call reopens it.
