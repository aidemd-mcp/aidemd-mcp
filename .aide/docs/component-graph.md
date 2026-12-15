# Component Graph

How AIDE describes a distributed system: several projects, each in its own repository, that together do one job. An app project has a **cascading intent tree** (each spec narrows its parent). A system has a **component graph**: its components are the nodes, what one component uses of another is an edge, and the system intent at the root says why the whole exists and how the components interact.

The component graph lives in a project of its own, a **system documentation project**, which holds no app code: only `.aide/system.aide`, the `component/` folders and a README. Every agent that works across projects (the spec writer drafting it, the aligner walking it, an architect planning a change that crosses projects) reads it the same way, with the vocabulary below.

## The parts

| Part | Where | What it is |
|---|---|---|
| **Component graph** | the whole system documentation project | The description of the system: the system intent at the root, components as nodes, component consumes as edges. |
| **System intent** | `.aide/system.aide` | The root. Why the system exists, who uses it from outside and where its edge is, and what it never does. Its `## Strategy` holds the interaction sequences. |
| **System key** | `name` in `system.aide` | The one word everything uses for the system (`aidemd-suite`), such as an app's `componentOf`. Lowercase kebab case. Every component of the system carries the same key; only one system root may hold it, so a key always resolves to exactly one system. |
| **Component** | `component/<name>/component.aide` | A node: something that runs or ships on its own and belongs to whoever builds it. |
| **Project** | a top-level component | A repository. A project is a component of the system, and it may provide further components of its own: one repository, several components. |
| **Provides** | `provides` in `component.aide` | A surface the component owns and offers to the rest of the system: an endpoint, a file layout, a command, a queue. |
| **Component consumes** | `consumes` in `component.aide` | An edge: the link from one component's `consumes` entry to a surface another component `provides`. |
| **Interaction sequence** | one line of the system intent's `## Strategy` | An ordered chain of interactions between components over their component consumes: who owns each surface, who writes to it, who reads it later, in what order, and what happens when a step is late, repeated or lost. |
| **`componentOf`** | an app project's `.aide/intent.aide` | The one link from an app project to its system: the system key. |

### Projects and their components

A project is a top-level component; its own components sit inside its folder:

```
component/
├── aidemd-mcp/component.aide                 ← a project that is one component
├── aidemd-supervisor/component.aide          ← a project…
│   └── component/
│       ├── api/component.aide                ← …that provides four components
│       ├── bridge/component.aide
│       ├── cli/component.aide
│       └── dashboard/component.aide
└── aidemd-cloud/component.aide
    └── component/api/component.aide
```

A component's path is its name: `aidemd-supervisor/bridge`. A project that only groups its components provides and consumes nothing itself. Every component's `source` names the repository it is built in, at every level, so a project needs no file of its own beyond its top-level `component.aide`.

### Component consumes

An edge is written on the consuming side, as the path of the surface it uses:

```yaml
# component/aidemd-mcp/component.aide
consumes:
  - aidemd-supervisor/bridge/surface/notice     ← edge: aidemd-mcp → the bridge's notice
  - brain-md/surface/brain-tools
provides:
  - name: session-records
    description: "Each session's logs, presence and status on disk, and the machine's id: the machine's only record of its sessions."
    kind: files
    auth: [local-user]
```

`<component path>/surface/<surface name>` must name a surface that component provides. A component may be consumed by many and consume many, which is why this is a graph and not a tree.

### Interaction sequences

The system intent's Strategy is a list of interaction sequences, one line each, end to end. A sequence names the components (at any depth: `aidemd-supervisor/bridge`) and the surfaces it passes through, in order, and ends with the rule that keeps it correct when a step fails:

> aidemd-mcp writes each session record to its `session-records` and sends the bridge a `notice` after each write; the bridge reads `session-records` and pushes the changed state to `supervisor-api`; AIDE never waits on the bridge, and the bridge's own scan catches a lost notice.

Component consumes say who can use what. Interaction sequences say what actually happens over them, and why that order is safe. The sequences are the only place the graph is told as a story, so they carry the decisions that cross projects: who owns which data, which contract is versioned and who ships first, how a credential is issued.

## What is not in the graph

**The graph holds only what components provide to, and consume from, each other within the system.** A project does much more than that, and none of the rest belongs here:

- a surface only outside users consume (a public API, a CLI for humans, a web page), unless another component of the system consumes it too;
- what a component consumes from outside the system (a payment provider, a mail service, a cloud API);
- a component's internals: its modules, its database tables, its own log files, background jobs, anything no other component in the system reads or writes.

All of that is documented in the project's own repository: its root intent, its module specs, its README and API docs. A surface that is in the graph is documented there too, in full, next to everything that is not in the graph; the graph's `provides` entry is a one-line description and, optionally, a `docs` link to that full documentation. The graph never restates a project's details, and a project's specs never cite the graph's contents (see [aide-spec.md § Nothing outside the root intent](./aide-spec.md#nothing-outside-the-root-intent)).

## The files

### `.aide/system.aide`

Frontmatter: `scope`, `approval`, `name` (the system key), `description`, `intent`. The intent says what the system is for, who uses it from outside and where its edge is, and what it never does. No outcomes and no version field. Its body is a `## Strategy` and nothing else: one interaction sequence per line, each ≤ ~80 words, the file ≤ ~200 lines. No References section, no member list, no repository URLs: those live in each `component.aide`'s `source`.

### `component.aide`

Frontmatter only, no body:

- `source`: the repository URL the component is built in.
- `description`: what it does, provides or allows, naming no other component.
- `consumes`: the surfaces it uses, as `<component path>/surface/<name>`; required, may be empty.
- `provides`: its surfaces, each with `name`, `description` (what crosses it and what for, naming no component), `kind` (`http`, `websocket`, `grpc`, `queue`, `database`, `files`, `cli`, `mcp`, `other`), `auth` (a list from `none`, `api-key`, `basic`, `bearer`, `session`, `oauth2`, `oidc`, `mtls`, `signature`, `one-time-code`, `local-user`, `other`; `none` only alone) and an optional `docs` link; required, may be empty.

One surface per interface. A package, a library or an export is not a surface: a contract package that components share is named in the interaction sequence that relies on it. Names (the system key, component folders, surface names) are lowercase kebab case.

## Rules every agent checks

- **An interaction sequence uses only component consumes that exist.** A sequence that passes through a surface no `consumes` entry reaches, or that a component does not `provide`, is wrong.
- **A component consume that no sequence uses is suspect.** Either a sequence is missing or the edge is stale.
- **Every `consumes` entry resolves** to a surface its component provides.
- **A system key belongs to exactly one system root.** Every component of the system carries the key, but no two system roots share one. Where keys are registered and how that is enforced belongs to the brain, not to this doc.
- **The graph holds only what the system's components exchange.** Anything else is the project's own documentation.
- **Settled decisions of the system** go in the system documentation project's own `session.aide`, and the durable ones become interaction sequences.

## Who works on it

- **`aide-spec-writer`** drafts `system.aide` and `component.aide` from the orchestrator's interview, as it drafts `.aide` frontmatter for an app.
- **`aide-aligner`**, in a system project, walks the graph: it allows each component's repository for reading, checks every interaction sequence against the component consumes, and checks each `component.aide` and the system Strategy against that project's own specs (its root intent and module specs). It writes what it finds as a `todo.aide` in the system documentation project. It never reads code across repositories; code drift stays each project's own QA.
