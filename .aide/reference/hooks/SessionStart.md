---
name: SessionStart
description: Fires when a Claude Code conversation starts, resumes, is cleared or is compacted; AIDE opens or joins its session log and records the session as working.
---

# SessionStart

## When Claude Code sends it

When a conversation starts or resumes, after `/clear` (with a new session id), and after compaction (with the same session id). Its `source` says which: `startup`, `resume`, `clear` or `compact`.

## What AIDE records

The session's presence becomes **working**, with the time and the Claude Code process id from `CLAUDE_PID`. Then, by source:

- **startup, resume (or any other source):** opens the conversation's session log with one `started` line written by the hook, and adds it to the project's status index. A conversation that already has a log gets no second `started` line.
- **clear:** `/clear` gives the conversation a new session id. The hook finds the conversation it came from by the same `CLAUDE_PID` and joins the new id to that conversation's log, writing one `cleared` line. It never opens a second log, and it does not close the conversation. With no `CLAUDE_PID`, or no log to join, the new id gets its own log.
- **compact:** writes one `compacted` line. Nothing else changes.

## Effect on the observer

The conversation appears as open in its project, before the agent reports anything, and the page shows its opened, cleared or compacted line in the session's history. If the ping finds no observer running, the hook starts the page.
