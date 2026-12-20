---
name: aide_allow_path_read
description: Lets aide_discover and aide_read read one folder outside the project, read-only, until the server process ends.
---

# aide_allow_path_read

Opens one folder outside the project to `aide_discover` and `aide_read`. The agent names the folder and why it is needed.

## When to call it

- At `/aide` boot, for each related project, once its note in the brain gave the folder: for example the project that describes a system this project belongs to.
- When the user asks for a folder outside the project to be read.

A folder inside the project needs no allow. The agent decides from the brain whether a folder is related; the tool does not check that.

## Parameters

| Name | Required | Meaning |
|---|---|---|
| `path` | Yes | The folder to allow: an absolute path, or one relative to the project's root. For a project, the folder that holds its `.aide/`. |
| `label` | Yes | A short name for the folder, shown in the session's history. At most 200 characters. |
| `reason` | Yes | `system-root` (the project that describes a system this project belongs to), `system-component` (the project of another component of that system), `contract` (the folder of a contract this project publishes or uses) or `user-request` (the user asked for it). |
| `details` | With `user-request` | The user's actual request, in the user's own words. Optional for the other reasons. At most 4000 characters. |

## What it returns

- `Allowed: <folder>`, also when the folder was allowed before, which replaces its earlier entry.
- `Already allowed: <folder>`, when a folder that holds it is allowed. Nothing is added.
- As an error, `Not allowed:` and the rule that refused it: the path is not an existing folder, lies inside the project or holds it, the reason is unknown, a `user-request` has no details, the input is invalid, or the allow could not be recorded.

## Guarantees

- Read-only: an allow never lets anything be written.
- An allow covers the folder and everything inside it, nothing beside it.
- It lasts until the server process ends and is never saved, so a new session allows its folders again.
- Each allow is recorded in the session log by the tool itself. An allow that cannot be recorded is refused, so it works only once `aide_orchestration_begin` has recorded that the session ran `/aide`.
- A refused call allows nothing.
