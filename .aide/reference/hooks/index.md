---
name: hooks
description: The five Claude Code hook events AIDE listens to, and what each one records in a conversation's session log.
---

# AIDE Claude Code hooks

Claude Code runs hooks itself, apart from the AIDE server, at fixed moments in a session. AIDE listens to five of them through one command that runs this machine's installed AIDE server directly with node (`node "<install>/dist/index.js" hook`), registered in each developer's own uncommitted `.claude/settings.local.json`. Each call records the session's **presence**: whether it is working, waiting on the user or ended, when, and the Claude Code process it runs in. Most calls also write a **status line** to the conversation's session log: opened, closed, reopened, cleared or compacted. Every conversation gets a log, whether or not it runs `/aide`.

That is how the session guard knows which conversations are open, even when an agent never reports anything. What a session is doing (its pipeline, phase and files) comes from the agent's own reports through [aide_session_event](../tools/aide_session_event.md).

| Event | Presence | Status line |
|---|---|---|
| [SessionStart](./SessionStart.md) | working | `started` for a new conversation; `cleared` after `/clear`; `compacted` after compaction |
| [UserPromptSubmit](./UserPromptSubmit.md) | working | `reopened` when the conversation was closed |
| [PostToolUse](./PostToolUse.md) | working, and links the session to its log | `reopened` when the conversation was closed |
| [Stop](./Stop.md) | waiting on the user | none |
| [SessionEnd](./SessionEnd.md) | ended | `closed`, except when the session ends for `/clear` or a resume |

## What every hook call does

1. Reads the event Claude Code sends (the session id, the event name, the project folder and the transcript's location) and the Claude Code process id from `CLAUDE_PID`.
2. Records the session's presence (state, time, event, transcript location and process id) in per-user storage outside the project.
3. Writes the event's status line, if it has one, to the conversation's session log, and updates the project's status index.
4. Pings a running observer so open pages update without a reload. When the ping finds no observer, it starts the page in the background, detached and unawaited.

## Guarantees

- **Silent.** A hook prints nothing. On some events Claude Code would show printed text to the agent, so AIDE never prints.
- **Never fails the agent.** Every call exits successfully, whatever goes wrong: a malformed input, an unwritable disk or an observer that is off.
- **Never blocks.** A hook never asks anything and never stops the agent's work. It gives up on its own work after one second.
- **Closes only its own conversation**, and never deletes anything.
- **Records first.** Presence and the status line are written before the observer is contacted, so they survive the observer being off.

## When a hook never runs

Claude Code does not always send SessionEnd: a window closed, a crash or a force-kill can end a conversation with no `closed` line. Its log then still reads open, and the next session of the project gets a HALT naming it. The agent checks whether that conversation is really gone (its presence, its process and its transcript) and asks the user; only on the user's yes is it closed, with [aide_session_end](../tools/aide_session_end.md). A transcript whose last record says the session finished is shown as evidence, never acted on alone.
