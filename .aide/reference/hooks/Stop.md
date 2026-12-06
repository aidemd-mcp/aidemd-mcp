---
name: Stop
description: Fires when the agent finishes its turn; AIDE records the session as waiting on the user.
---

# Stop

## When Claude Code sends it

When the agent finishes its turn and hands control back to the user.

## What AIDE records

The session's presence becomes **waiting on the user**, with the time and the Claude Code process id. No status line is written: a session waiting on the user is still open.

## Effect on the observer

The session shows as waiting on the user. It still counts as the project's open session.
