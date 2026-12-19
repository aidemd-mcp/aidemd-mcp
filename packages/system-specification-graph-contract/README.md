# @aidemd-mcp/system-specification-graph-contract

The format of an AIDE system specification graph. AIDE documents a distributed system as a graph: one `system.aide` file for the system, and one `component.aide` file for each project, subcomponent and queue in it. This package holds the rules for the frontmatter of both files, as Zod schemas, TypeScript types and JSON Schemas.

It is the format only. It reads no files and writes none.

```sh
npm install @aidemd-mcp/system-specification-graph-contract zod
```

Node 20 or later, ESM only. `zod` is a peer dependency, so your app and this package share one copy.

## Check a file's frontmatter

Parse the YAML between the `---` lines yourself, then hand the value to the schema:

```ts
import { component } from "@aidemd-mcp/system-specification-graph-contract";
import type { Component } from "@aidemd-mcp/system-specification-graph-contract/types";

const result = component.safeParse(frontmatter);
if (!result.success) console.error(result.error.issues);
else {
	const parsed: Component = result.data;
	console.log(parsed.type, parsed.name);
}
```

`system` does the same for `system.aide`.

## What is in it

| Import | What it holds |
|---|---|
| `@aidemd-mcp/system-specification-graph-contract` | The Zod schemas |
| `…/types` | One type per schema, with the same name and a capital letter: `component` and `Component` |
| `…/system.schema.json` | The JSON Schema (Draft 2020-12) for `system.aide` |
| `…/component.schema.json` | The JSON Schema (Draft 2020-12) for `component.aide` |

The schemas come in three groups:

- **The files people write:** `system`, and `component`, which is a `project`, a `subcomponent` or a `queue`.
- **The parts inside them:** a `surface` or a `channel` a component provides, a package it publishes (`publishesItem`), the references to these (`providesReference`, `publishesReference`), and shared values such as `key`, `keyPath`, `source` and `auth`.
- **The graph built from them:** `node`, `port` and `edge`, with one schema for each kind.

## Without TypeScript

Each JSON Schema's `$id` is the address of the published file, for that exact version:

```
https://unpkg.com/@aidemd-mcp/system-specification-graph-contract@0.1.0/dist/component.schema.json
```

The JSON Schemas accept and refuse the same frontmatter as the Zod schemas, with one exception. In a list of objects, no two items may share a `key`. JSON Schema has no rule for that, so the list carries the note `"x-aide-key": "key"` instead, and a validator lets the repeated key through.

## What it does not check

Each schema looks at one file's frontmatter. Whether a reference points at something that exists, or a file sits in the right folder, needs the whole project, and so does the text below the frontmatter.
