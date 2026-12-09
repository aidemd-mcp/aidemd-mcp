# Contracts

Read this before publishing a release of this package.

## The rule

A contract is published from the repo of the system that enforces it, as its own `-contract` package, so no consumer installs a server to get types. There is no separate repo of shared types: each owner publishes its own contract (aidemd-telemetry publishes `@aidemd-mcp/telemetry-contract`; brain-md publishes `@aidemd-mcp/brain-md-contract`, its whole outward contract, today the kanban board format). Contract packages are runtime dependencies, never devDependencies, pinned to an exact version. A consumer declares only the packages its own code imports.

The observer page this package serves is a globally installed program: it runs from the user's global AIDEMD install, not from a project's dependencies.

The full cross-project map lives in the brain, on the AIDEMD project note.

## What this repo installs

| Package | Version | Imported by | Owner |
|---|---|---|---|
| `@aidemd-mcp/telemetry-contract` | `1.0.0`, exact | `src/service/telemetry` (and the tests of `src/service/observer/composePing`) | aidemd-telemetry |
| `@aidemd-mcp/brain-md-contract` | `0.1.0`, exact | `src/service/observer/kanban` (`shared/checkNote`, `shared/buildBoardTask`, the `ContractIssue` type), from the `/kanban` subpath | brain-md |

The telemetry contract defines the usage ping: its schema and `check`, the field descriptions that say exactly how each field is counted, the closed lists and bucket edges, the listener's address and answers, and a consumer guide (`guide.md` in the package). The guide and the schema's field descriptions are the spec for this repo's ping code; where this repo's specs differ, the contract wins.

The contract shares this repo's own zod. `package.json` pins `zod` to exactly the version the contract's owner and the deployed listener are locked to (`4.6.7` today), so the `check` this repo runs before posting gives the same answer the listener gives. A contract upgrade that changes that zod changes this repo's pin in the same change. `npm ls zod` shows the contract's zod deduped against the top-level one.

`@aidemd-mcp/brain-md-contract` (from brain-md, renamed from the planned `kanban-contract` before its first publish) holds the kanban board format: Zod schemas, derived types and the pure board rules (`readBoard`, `listTasks`, `checkBoard`), imported from `@aidemd-mcp/brain-md-contract/kanban`. Its consumer guide is the package's README. It shares this repo's zod (a peer, `^4.6.7`). The observer's board reader checks each task, sprint and epic note against it and reads titles and priorities the contract's way; a note that fails still shows, marked, never hidden. `package.json` and `package-lock.json` name it exactly as npm will serve it (the registry URL, with the tarball's integrity hash), and no file in the repo points at a local copy. Until brain-md publishes 0.1.0, it is installed in `node_modules` from brain-md's local tarball, so a clean install on another machine or in CI fails; once it is published, delete `node_modules/@aidemd-mcp/brain-md-contract` and run `npm install` to fetch it from npm.

## What this repo publishes

No contract package today.

## Release order for a contract upgrade

1. The owner publishes the new contract version.
2. The owner deploys the system that enforces it (for the ping: the listener accepting the new version).
3. Only then raise this repo's pin, and release.

Send exactly the ping version this release was tested against, never one missing from the pinned package's `knownVersions`. No release may send a version before the deployed listener accepts it.

## Pre-publish checklist

1. Every contract pin is exact (no `^` or `~`), and every contract resolves from the npm registry in `package-lock.json`, never from a local file.
2. `package.json`'s `zod` is the exact version the telemetry contract and the deployed listener use, and any zod bump was matched to theirs and verified with the full suite and the contract's `check` on a composed ping.
3. `npm ls zod` shows the contract's zod deduped.
4. The ping version sent is in the pinned package's `knownVersions`.
5. When a ping field was added or its meaning changed, the telemetry notice (`src/service/telemetry/consent/noticeText`) and the README's Telemetry section changed in the same release.
6. `npx vitest run` is green; it includes the test that the notice and the README name every field the contract describes.
