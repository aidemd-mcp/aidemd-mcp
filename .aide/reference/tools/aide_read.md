---
name: aide_read
description: Reads one .aide file inside the project, or inside a folder this session allowed, and returns its content with its type, the other specs in its folder and the links it contains.
---

# aide_read

Reads a single spec with enough context to decide the next read in one call.

## When to call it

After `aide_discover`, to open a specific spec.

## Parameters

| Name | Required | Meaning |
|---|---|---|
| `path` | Yes | Path of the `.aide` file to read. It may lie inside the project, or inside a folder this session allowed with `aide_allow_path_read`. |

## What it returns

- The file's raw content.
- Its type: intent, research, plan or todo.
- The other spec files in the same folder. Inside the project they are named relative to the project root; inside an allowed outside folder they are named by absolute path, so each can be passed straight back to `aide_read`.
- The links found in the content: relative paths, inline references and URLs.

A path that cannot be read comes back as a message in the content, with no siblings and no links:

- A path outside the project and outside every allowed folder: `Not allowed: <path> is outside this project, and no folder this session allowed holds it.` The message names `aide_allow_path_read` as the way to allow its folder.
- An access check that failed: `Could not check whether <path> may be read: <reason>`.
- A path that does not exist inside the project or inside an allowed folder: `Path not found: <path>`. A missing path outside both gets the `Not allowed:` reply, the same as an existing one, so the reply never tells whether a file outside exists.

## Guarantees

- Read-only.
- Never reads outside the project except inside a folder allowed with `aide_allow_path_read`.
