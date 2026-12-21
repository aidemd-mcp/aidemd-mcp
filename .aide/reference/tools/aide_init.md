---
name: aide_init
description: Installs AIDE into a project one category at a time, writing new files itself and asking before anything is overwritten.
---

# aide_init

Bootstraps a project: methodology docs, the tool and hook reference, agents, skills, the MCP entry, the brain config, IDE support, Claude Code hooks and the README badge.

## When to call it

When AIDE is set up in a project for the first time.

## Parameters

| Name | Required | Meaning |
|---|---|---|
| `framework` | No | `claude`, `cursor`, `windsurf` or `copilot`, to override detection. |
| `path` | No | The project root, when it is not the server's working directory. |
| `category` | No | The category to apply. Omit it on the first call. |

## How it works

1. **First call, no `category`:** a summary of every step with its name, status (`would-create`, `would-overwrite`, `would-skip`, `exists`), category and file path, but no file content. It also returns the detected framework and candidate brain folders.
2. **One call per category:** the tool writes every `would-create` file, and every approved `would-overwrite` file, and returns a manifest (`created`, `overwritten`, `exists`). The agent never sees or writes file content.

The agent walks the categories one at a time, in this order: methodology, reference, agents, skills, mcp, brain, ide, hooks, readme. A category with only new files is applied without asking. A category that would overwrite a file is applied only after the user approves. Framework, MCP merge, brain folder and IDE choice are always asked.

Every call first makes sure this machine has its AIDE id, a file in AIDE's per-user folder outside every project. A missing id is created without asking and an existing one is never replaced. The reply returns it as `machineId`: `{ state: "created" | "present", id, file }`.

## Exceptions

- **Machine id fault:** an unreadable, broken or uncreatable id file stops the install. `steps` is empty, nothing is planned or written, and `machineId` is `{ state: "unreadable" | "broken" | "not-created", file, message }`. The agent tells the user the message and the file and never edits, replaces or deletes the file itself.
- **Project note:** on a fresh project the brain category also carries a content-free `Project note (brain)` step, whose instructions name this machine's id. The agent follows them once the brain is seeded and its tools are loaded in the session. When the brain is not reachable yet, the first `/aide` boot after the restart checks for the note and writes it.
- **MCP:** the tool returns the entry to add; the agent merges it into the existing config. When the aide package is missing from the global install (`globalPackage.state` is `missing`), the step says to install it first, and nothing is merged if the install fails. When the check could not run (`unchecked`), the step says not to merge yet and names no install command.
- **Hooks:** when the global-install check could not run, nothing is written and the step says so, with no install command.
- **Brain:** the tool creates `.aide/config/brain.aide` only when it is absent, never over an existing one. Sections are added and migrated through `aide-brain config`.
- **Session record:** the tool never writes it; its step tells the agent to call `aide_scaffold` with type `session`.
- **VS Code:** returns a command for the agent to run.

## Guarantees

- Nothing is overwritten without the user's yes.
- An existing brain config or session record is never replaced.
