---
name: UserPromptSubmit
description: Fires when the user sends a message; AIDE records the session as working and reopens its log if it was closed.
---

# UserPromptSubmit

## When Claude Code sends it

Each time the user sends a message, before the agent works on it.

## What AIDE records

The session's presence becomes **working**, with the time and the Claude Code process id. When the conversation's newest status line is `closed` (its end hook ran, or another session closed it with the user's yes), the hook writes a `reopened` line: the user came back, so the conversation is open again.

## Effect on the observer

The session shows as working. A reopened conversation shows as open again, with a "Session reopened" row in its history, and counts in the one-open-session check from then on.
