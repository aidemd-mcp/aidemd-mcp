---
name: PostToolUse
description: Fires after every tool call; AIDE records the session as working, links it to its session log and reopens the log if it was closed.
---

# PostToolUse

## When Claude Code sends it

After each tool call the agent makes, whatever the tool.

## What AIDE records

The session's presence becomes **working**, with the time and the Claude Code process id. When the conversation's newest status line is `closed`, the hook writes a `reopened` line.

When the tool was [aide_orchestration_begin](../tools/aide_orchestration_begin.md) or [aide_session_event](../tools/aide_session_event.md), its reply ends with `[observer-session <id>]`. The hook reads that id and records it with the presence, which links this Claude Code session to its session log.

## Effect on the observer

The session shows as working. Once linked, the observer knows which Claude Code session is behind each log, so it can show whether the session is still alive.
