---
name: aide_discover
description: Maps where the project's .aide specs live, or gives one module's ancestor chain and subtree, or a system documentation project's files as written, so agents read intent before code.
---

# aide_discover

The map of the cascading intent tree. Agents use it instead of searching the file system for `.aide` files.

## When to call it

- Without a path, once at boot, to see where specs live.
- With a module's path, before working on that module or delegating work on it.
- With the root of a folder allowed with `aide_allow_path_read` (a system's root, for example), to read what lies there.

## Parameters

| Name | Required | Meaning |
|---|---|---|
| `path` | No | A folder to drill into. It may lie inside the project, or inside a folder this session allowed with `aide_allow_path_read`. Omit it for the project-wide map. |

## What it returns

- **Without `path`:** a light map of the whole project: every spec file's location, its type tag (system, component, intent, research, plan, todo; a plan or todo tag carries its status, e.g. `[plan: approved]`, and a proposed intent spec reads `[intent: proposed]`) and each spec's one-line description. Only the head of each file is read.
- **With `path`:** first the ancestor chain, every spec from the project root down to that folder with its description, its alignment (`aligned` or `misaligned` when set) and `[proposed]` when the user has not approved it, then the folder's subtree with summaries and warnings, such as an orchestrator with several helpers and no spec, or a system or component spec in the wrong place.
- **In a system documentation project** (one whose `.aide` folder holds `system.aide`), here or allowed outside: every system and component file as written, each under its key path (`system` for `.aide/system.aide`), or only one component's folder when `path` names it. The text of each file is returned unchanged. It is followed by `Broken (<k>):`, naming the files the system reader finds broken. Items that are only suspect, such as a channel nothing reads, are not shown.
- **A path outside the project, inside an allowed folder:** the same view as inside the project, taken from the root of the project the path lies in (the nearest folder with its own `.aide` folder, never above the allowed folder), headed `read-only, allowed as <label>`.
- **A path outside the project and outside every allowed folder, whether or not the path exists:** `Not allowed: <path> is outside this project, and no folder this session allowed holds it.` The message names `aide_allow_path_read` as the way to allow its folder.
- **An access check that failed:** `Could not check whether <path> may be read: <reason>`.
- **A path that does not exist,** inside the project (app or system project) or inside an allowed folder: `Path not found: <path>`. A missing path outside both gets the `Not allowed:` reply, the same as an existing one, so the reply never tells whether a folder or file outside exists.

## File types it recognizes

| File | Meaning |
|---|---|
| `.aide` | Intent spec (the default name). |
| `intent.aide` | Intent spec, used when a `research.aide` sits in the same folder. |
| `research.aide` | Research gathered for the module. |
| `plan.aide` | The architect's implementation plan. |
| `todo.aide` | QA's list of where the code drifted from intent. |
| `system.aide` | The root of a system documentation project, only at `.aide/system.aide`. |
| `component.aide` | One component of a system, at `component/<name>/component.aide`, nesting as `component/<name>/component/<name>/component.aide`. |

A folder never holds both `.aide` and `intent.aide`.

## Guarantees

- Read-only: it writes nothing, inside or outside the project, and never allows a folder itself.
- Never reads outside the project except inside a folder allowed with `aide_allow_path_read`.
