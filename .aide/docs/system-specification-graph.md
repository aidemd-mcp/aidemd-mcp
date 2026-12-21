# System Specification Graph

In AIDE, a distributed system is documented as a **system specification graph**: each node is a component of the system, and the components work together toward a single purpose. A component provides surfaces, and consumes the surfaces of other components in the system; each of those links is an edge of the graph. Every component plays a role. A project is itself a component of the system, and may contain subcomponents of its own. A queue is a special component that acts as a medium: it provides channels of asynchronous communication between other nodes in the system. Its channels are enqueued to and dequeued from, and each of those links is an edge too: an indirect one, because the queue sits between the components. When one component enqueues messages on a channel and another dequeues them, the second consumes the first's messages through the channel, so their two indirect edges link the two components.

At the root of the system specification graph is the system intent. It describes, at a high level, the purpose of the system and its Strategy. The Strategy is a list of interaction sequences: each one follows the components, in order, through the surfaces and channels between them. Each sequence ends by stating how the system handles a hand-off between components that is late, duplicated or lost.

The system specification graph lives on its own, in what AIDE defines as a **system specification project**. It holds no app code: only a single root `system.aide` spec and `component.aide` specs, each holding a pointer (`source`) to the git repository where its code resides, once it has one. The system intent names the system with its **system key**. An app project says where it fits in its root intent's `system` field. It lists the graphs the project is part of and, for each, the components of that graph that this project holds and where they are in the code:

```yaml
system:
  graph:
    - key: aidemd-suite
      source: https://github.com/aidemd-mcp/aidemd-suite
      component:
        - key: aidemd-supervisor
          role: project
        - key: aidemd-supervisor/bridge
          role: subcomponent
          module: src/entry/bridge
          provides:
            - key: notice
              module: src/entry/bridge/notice
```

- `graph[].key`: the system key, which is what finds the system.
- `graph[].source`: the address of the system specification project's repository, so anyone reading a public repository knows which system is meant; left out until that repository exists.
- `component[].key`: the component's key path in that graph.
- `component[].role`: the part it plays, the same `role` its `component.aide` has: `project`, `subcomponent` or `queue`.
- `component[].module`: the folder in this project where a subcomponent or queue starts. A project has none: it starts where its `.aide/` folder is. Work under a component's module is work on that component; work anywhere else is work on the project.
- `component[].provides` and `component[].publishes` (optional): for a surface, channel or package of that component, its `key` in the graph and the `module` that is its entry point. One that is not built yet is left out, and so is a package that is the whole project. The imports show the rest: following them down from the module gives everything behind the surface, and following them up from any other module shows which surfaces a change there can reach.

Only keys and places are written here. What a component does, offers and consumes is read from the graph. Most projects are part of one graph. One can be part of several: each system has its own graph, and none of them needs to know about the others. No graph is listed twice, and no component twice within a graph.

**How a project reaches its system.** The field holds no folder: where the system specification project is checked out differs on every machine. The system's own note in the brain records its folder for each machine, under that machine's AIDE id, and the project's note records which system it belongs to, as its root or as a component. At the start of `/aide`, the agent takes the system key from this field, finds the system's note, takes this machine's folder, opens it read-only with `aide_allow_path_read` and checks that its `.aide/system.aide` carries that key; when the note or the folder is missing, it asks the user once and records the answer in the note. Then `aide_discover` on the system's folder shows its graph. The graph says how the project connects, not a limit on what it builds.

Every agent that works across projects (the spec writer drafting it, the aligner walking it, an architect planning a change that crosses projects) reads it the same way, with the vocabulary below.

## The parts

| Part | Where | What it is |
|---|---|---|
| **System specification graph** | the system specification project | How AIDE documents a distributed system: a graph whose nodes are components and whose edges are component consumes. Taken together, it is the system: components working together through the surfaces and channels between them. |
| **System key** | `key` in `system.aide` | The one word that identifies a system (`aidemd-suite`); its readable name is `name`. Any number of app projects name the same key in their `system`, but only one system intent may hold it: the key is unique on the system root, so it always resolves to exactly one system. Lowercase kebab case. |
| **System intent** | `.aide/system.aide` | The top of the graph: a short, plain-language statement of what the system does and what it is for. The north star every component and interaction sequence serves. |
| **Strategy** | `## Strategy` in `system.aide`, next to the system intent | A list of interaction sequences, each bullet describing the order of events where hand-offs flow between components of the system. |
| **Interaction sequence** | one bullet of the Strategy | An ordered chain of interactions between components, across their component consumes: which component acts first, which acts next, in what order and with what timing, and how the system handles a hand-off between components that is late, duplicated or lost. |
| **Project** | a top-level component | A container of components: the node for one AIDE project, a folder with its own `.aide/` and root intent. That is usually a whole repository, but one repository can hold several projects. Two apps under one `.aide/` are one project with two subcomponents. It is itself a component of the system. Its `source` names the repository the project is kept in. |
| **Component** | `component/<key>/component.aide`, and `component/<key>/component/<key>/component.aide` for one inside a project | A node: a part of the system that runs on its own. Either a piece of an app project (one module, or a collection of modules that makes up a logical section of the app), or a queue. It provides surfaces and may consume surfaces other components provide. |
| **Component key** | the component's folder | What identifies a component: its folder name, lowercase kebab case, never written as a field. Its key path is the folders from its project down, without the `component/` folders (`aidemd-supervisor/bridge`); its readable name is `name` in its `component.aide`. |
| **Reference** | an item of `consumes`, `enqueues`, `dequeues`, `installs` or `deadLettersFrom`, and the target of a link in an interaction sequence | How the graph points at something: `<key path>#<frontmatter path>`. Before `#` is the component's key path, its folders; after it is a path into that `component.aide`'s frontmatter, one step per level. Through an object, a step is a field name (`#description`). Through an array of objects, a step is the item's `key`: every object in an array has one, and the file type's JSON Schema marks it as the array's key, so an agent reads it from the schema instead of guessing (`#provides/audit-website`). Through an array of strings, a value is its own key: the step is the string itself, and it is always the last step. A runtime edge points at a surface or channel, so it is written `<key path>#provides/<key>`; an `installs` edge points at a published package, written `<key path>#publishes/<key>`. The field an edge sits in says what it must find. |
| **Component role** | `role` in `component.aide` | The part a component plays in the system: `project` (top level only), `subcomponent` (a piece of an app project, under its project or under another subcomponent), or `queue` (a logical component of channels, under the project where it is defined). Nothing sits under a queue. |
| **Surface** | an item of a component's `provides` with `type: surface`, on any component but a queue | The face a component owns for other components to act upon directly (calling it, reading it, writing to it), through a protocol (`kind`) and an auth method (`auth`): an HTTP API, a CLI, an MCP server, a file layout. Only the components that act upon it have an edge to it. A surface is not a channel: what a component does after a call (writing data, enqueuing a job) stays behind its surface, and a component that later takes that job off a channel never touches the surface. Its asynchronous API is that channel instead: the channel's published payload schema, an AsyncAPI document, is to a channel what an OpenAPI document is to an HTTP surface. |
| **Provides** | `provides` in `component.aide` | The list of what a component offers the rest of the system: its surfaces, or, on a queue, its channels. |
| **Consumes** | `consumes` in `component.aide` | The opposite of provides: the list of surfaces a component uses from other components. *Consumes* means the component reaches out to the surface (reads it, calls it, posts to it) and breaks if its contract changes. It implies no response and no timing; the surface's `kind` and the interaction sequence say those. |
| **Component consumes** | the items of every component's `consumes`, `enqueues`, `dequeues` and `installs` | The edges of the graph: together, the system's network of links between its nodes. Each one is the logical connection from a component to a surface or a channel another component provides. The name is short for what it says: the component consumes something, and the item's reference is the link that takes you to it. Each item is one **edge**, a direct or an indirect link. A `consumes` item is a **direct** edge: it uses a surface, through its protocol and auth method, written `<key path>#provides/<key>`. An `enqueues` or `dequeues` item is an **indirect** edge: it uses a queue's channel, written `<queue key path>#provides/<key>`. When one component enqueues a channel and another dequeues it, their two indirect edges link those two components: the second consumes the first's messages through the channel. An `installs` item is a **build-time** edge: the component's code includes something another component publishes, written `<key path>#publishes/<key>`. It is not a runtime link: once installed, the component runs that code itself and never reaches the publisher. |
| **Channel** | an item of a queue's `provides` with `type: channel` | A named route through a queue that carries one kind of message: the job or event type, whose payload is its parameters. It states how it is read (`poll` or `listen`), its auth method and where its payload schema is published. Written `<queue key path>#provides/<key>`. |
| **Enqueues** | `enqueues` in `component.aide` | The channels a component puts messages on. Each item is an indirect edge, from the component to the channel. |
| **Dequeues** | `dequeues` in `component.aide` | The channels a component takes messages off and consumes. Each item is an indirect edge, from the component to the channel; the opposite of enqueues. |
| **Publishes** | `publishes` in `component.aide` | The packages a component publishes for other components' code to include, such as a contract package: never a running face, so never a surface. It holds packages only. Each item has its `key`, a `description`, its `location` (the registry and the name, `npm:@aidemd-mcp/system-specification-graph-contract`, never a version) and an optional `docs` link. Written `<key path>#publishes/<key>`. |
| **Installs** | `installs` in `component.aide` | The published packages a component's code includes. Each item is a build-time edge, from the component to the published package; the opposite of publishes. Each component pins the version it installs in its own code, never in the graph. |
| **System specification project** | a project of its own | A type of project that holds no app code: the container for a system specification graph. |

### System specification project folder structure

The system intent spec, `.aide/system.aide`, sits at the root of the folder tree, above the `component/` folder. Top-level components are projects. Each project node represents a real software project with a root intent of its own. A project directory contains a `component.aide` spec and any number of subcomponents and queues, each defined as a `component.aide` spec under the project's `component/` folder:

```
aidemd-suite/                                 ← the system specification project (the system root)
├── .aide/system.aide                         ← system key, system intent and Strategy
└── component/
    ├── aidemd-mcp/component.aide             ← role: project, with no subcomponents
    ├── aidemd-supervisor/component.aide      ← role: project…
    │   └── component/
    │       ├── api/component.aide            ← …with four subcomponents
    │       ├── bridge/component.aide
    │       ├── cli/component.aide
    │       └── dashboard/component.aide
    └── aidemd-cloud/component.aide           ← role: project
        └── component/api/component.aide      ← role: subcomponent
```

A component's folder is its key, and its readable name is the `name` field in its `component.aide`. Its full key is the system key, a colon, then its key path, the folders without the `component/` folders: the subcomponent node at `aidemd-suite/component/aidemd-supervisor/component/bridge` is `aidemd-suite:aidemd-supervisor/bridge`. A reference adds `#` and a path into that component's frontmatter: `aidemd-suite:aidemd-supervisor/bridge#provides/notice` is the bridge's `notice` surface, the item of its `provides` whose `key` is `notice`. Everything before `#` is folders; everything after it is frontmatter, field by field, with an array item named by its `key`. Inside the graph, references leave out the `aidemd-suite:` prefix: `aidemd-supervisor/bridge#provides/notice`. A path can go deeper (`audits/rabbitmq#provides/audit-website-dead/deadLettersFrom`), and into an array of strings by the string itself, as its last step: `audits/rabbitmq#provides/audit-website-dead/deadLettersFrom/audits/rabbitmq#provides/audit-website`.

### Edges between nodes

A component consumes is written on the consuming side. When a component uses another component's surface directly, it names that surface in its `consumes`:

```yaml
# component/aidemd-mcp/component.aide
name: AIDE MCP Server
consumes:
  - aidemd-supervisor/bridge#provides/notice     ← edge: aidemd-mcp → the bridge's notice
  - brain-md#provides/brain-tools
provides:
  - key: session-records
    type: surface
    description: "Each session's logs, presence and status on disk, and the machine's id: the machine's only record of its sessions."
    kind: [files]
    auth: [local-user]
```

`<key path>#provides/<key>` in `consumes` must find a surface that component provides. A component may be consumed by many and consume many, which is why this is a graph and not a tree. The indirect form, through a queue's channel, is in [Queues and channels](#queues-and-channels).

A package is not a surface: nothing calls it at runtime. `provides` lists the faces of the running app; a package is built before anything runs, so it has its own list. When a component publishes one for other components' code to include, it lists it in `publishes`, and each component that includes it lists it in `installs`:

```yaml
# component/aidemd-mcp/component.aide
publishes:
  - key: system-specification-graph-contract
    description: "The system specification graph: the definitions and JSON Schemas of system.aide and component.aide."
    location: npm:@aidemd-mcp/system-specification-graph-contract

# component/aidemd-supervisor/component/dashboard/component.aide
installs:
  - aidemd-mcp#publishes/system-specification-graph-contract   ← build-time edge: the dashboard → the contract
```

A library a component uses only inside its own code is in neither list, and neither is a third-party package: its publisher is not a component of the system. The interaction sequence that relies on a published package says who publishes a new version first.

### Queues and channels

A queue is a medium. It does no work, and it does not care who puts messages on it or who takes them off: it provides **channels**. A queue node describes a logical component, the channels the system communicates over, not the architecture that runs them: the broker itself (RabbitMQ, SQS) is infrastructure. The queue's definition, the code that declares its channels, is stored in a project, and the queue node sits under that project. A channel is the job or event type: components send messages on it, each carrying a payload. Each component at either end writes its own side: the one that puts messages on a channel `enqueues` it, and the one that takes them off and handles them `dequeues` it. Neither names the other. The graph joins the two indirect edges on the channel, linking the two components: the receiver consumes the messages the sender enqueued. It is a hand-off, not a handshake: the two sides never need to be running at the same time, so the sender can enqueue while the receiver is down, and the receiver picks the message up later.

```
web ──consumes──▶ worker-api ──enqueues──▶ audits/rabbitmq#provides/audit-website ◀──dequeues── worker
```

Here the web app calls the worker API, the API puts the job on RabbitMQ, and the worker takes it off and runs it. Three nodes, because two components share the channels:

```yaml
# component/audits/component/rabbitmq/component.aide
name: Audit Job Channels
role: queue
source: <the audits repository, where the channels are declared>
description: The audits job channels, run on RabbitMQ, one durable channel per job type.
provides:
  - key: audit-website
    type: channel
    description: "{ websiteId }: crawl and audit one site. Visitor-facing jobs send priority 9 to jump bulk work."
    kind: [listen]
    auth: [basic]
    schema: <link to the published payload schema, an AsyncAPI document or a JSON Schema>
  - key: audit-website-dead
    type: channel
    description: audit-website jobs the worker rejected; same payload.
    kind: [poll]
    auth: [basic]
    schema: <the same payload schema as audit-website>
    deadLettersFrom: [audits/rabbitmq#provides/audit-website]

# component/audits/component/worker-api/component.aide
name: Worker API
role: subcomponent
provides:
  - key: enqueue-jobs
    type: surface
    description: Takes job requests as { queue, jobs, priority } and checks each against its channel's payload.
    kind: [http]
    auth: [api-key]
enqueues:
  - audits/rabbitmq#provides/audit-website

# component/audits/component/worker/component.aide
name: Audit Worker
role: subcomponent
dequeues:
  - audits/rabbitmq#provides/audit-website
```

A `dequeues` item says the component takes that channel's messages off and consumes them, and nothing more about it goes in the frontmatter. When the work a message triggers consumes surfaces of other components, those surfaces go in the component's own `consumes`, as flat edges with nothing saying which channel triggered them. Which job reaches which surface, and in what order, is told in the interaction sequence; the workflow's own steps, and how the worker routes a channel to its handler, stay in the component's own specs. When one channel carries several message types, the channel's description lists each type and its payload, and routing on the type field stays inside the worker too.

A channel has a surface's fields (`key`, `description`, `kind`, `auth`, an optional `docs`), with these differences:

- **`schema`** (required): a link to the channel's published payload schema, the contract every component that enqueues or dequeues it relies on. Like an HTTP API publishing an OpenAPI document, the component that defines the channel publishes it, as an [AsyncAPI](https://www.asyncapi.com) document or a plain JSON Schema. That is usually the component that dequeues it: its handlers decide what each message must hold, so the queue node sits under its project.

- **`kind`**: how a component reads it. `poll` means the component asks the queue for messages (SQS, or RabbitMQ's `basic.get`); `listen` means the queue pushes each message down an open connection (RabbitMQ's `basic.consume`). A broker that supports both lists both.
- **`deadLettersFrom`** (optional): dead-lettering is per channel, and it is defined once, on the dead-letter channel. A channel that exists to receive other channels' failures lists those channels in `deadLettersFrom`; the channels it names need nothing of their own. The broker moves a message there once the worker rejects it or it fails too often. The dead-letter channel may sit on the same queue node as the channels it names (a RabbitMQ dead-letter exchange) or on another one (an SQS redrive target), and one can receive from several channels. The broker moves the message, so it is not an edge; whatever reprocesses or alerts on the dead letters `dequeues` that channel like any worker.

How a broker orders and delivers messages, and its settings (durability, retry counts, priorities, visibility timeouts), are infrastructure: they live in the code `source` names. What the system relies on them for goes in the interaction sequence that runs through the queue, for example a worker making a repeated job harmless because a job can arrive twice, or a visibility timeout longer than the longest job so no job runs twice at once.

### Databases and file storage are not nodes

A database, a bucket, a shared folder, a search index or a cache is infrastructure, not a component: the graph has no node for it, even when several components share it. How a component uses its data is that component's own documentation. When data crosses components (which component writes it, which only reads it, who changes the schema and who ships first), say so in the interaction sequence that relies on it. When a database or bucket raises events for other components to handle (row changes, a notification for each new file), that part is acting as a queue: document it as a queue node, with its channels, and the components that handle them dequeue them.

### Interaction sequences

The system intent's Strategy is a list of interaction sequences, one bullet each, end to end, of up to about 150 words. A sequence names the components (at any depth: `aidemd-supervisor/bridge`) and the surfaces and channels it passes through, in order. Each sequence ends by stating how the system handles a hand-off between components that is late, duplicated or lost:

```markdown
- [aidemd-mcp](aidemd-mcp) writes each session record to its [session-records](aidemd-mcp#provides/session-records) and sends [aidemd-supervisor/bridge](aidemd-supervisor/bridge) a [notice](aidemd-supervisor/bridge#provides/notice) after each write; the bridge reads the records and pushes the changed state to the [supervisor-api](aidemd-supervisor/api#provides/supervisor-api) of [aidemd-supervisor/api](aidemd-supervisor/api). AIDE never waits on the bridge, and the bridge's own scan catches a lost notice.
```

A sequence links every component, surface, channel and published package the first time it names it, as a Markdown link. The text is what a person reads: a component's key path, or the item's key. The target is what an agent follows: the component's key path, or the item's full reference. A rendered page hides the target, so the sequence stays easy to read, and two items with the same key on different components are never confused, because each link has its own target. The target is a place in the graph, not a file path or a web address: a page that shows the graph turns it into a link to that component or item.

The sequences are listed in the order they happen, from setting the system up to its everyday use. One that runs on its own schedule comes after those, and a rule that holds across all of them comes last.

Component consumes say who can use what. Interaction sequences say what actually happens over them, and why that order is safe. The sequences are the only place the graph is told as a story, so they carry the decisions that cross projects: which component writes shared data (a database, a bucket) and which only reads it, which contract is versioned and who ships first, how a credential is issued.

## What is not in the graph

**The graph holds only what components provide to, consume from and pass through queues to each other within the system.** A project does much more than that, and none of the rest belongs here:

- a surface only outside users consume (a public API, a CLI for humans, a web page), unless another component of the system consumes it too;
- what a component consumes from outside the system (a payment provider, a mail service, a cloud API);
- infrastructure such as databases, file storage, search indexes and caches, shared or not (see [Databases and file storage are not nodes](#databases-and-file-storage-are-not-nodes));
- a component's internals: its modules, its own log files, background jobs, its handlers and how it routes a channel to one, anything no other component in the system reads or writes.

All of that is documented in the project's own repository: its root intent, its module specs, its README and API docs. A surface that is in the graph is documented there too, in full, next to everything that is not in the graph; the graph's `provides` item is a one-line description and, optionally, a `docs` link to that full documentation. The graph never restates a project's details, and a project's specs never cite the graph's contents (see [aide-spec.md § Nothing outside the root intent](./aide-spec.md#nothing-outside-the-root-intent)).

## The files

The graph describes what the system should do, in the present tense, whether or not it is built yet: it is what agents build to. Neither file carries a status. They are the project itself, as code is in an app, so git says what is approved: what is committed on the main branch is approved, and a change not yet there is a proposal. Commit a change to the main branch only once the user has approved it.

### `.aide/system.aide`

Frontmatter: `key` (the system key), `name` (the system's readable name), `description`, `intent`. The intent says, in plain language, what the system does and what it is for. No outcomes, no version and no status. Its body is a `## Strategy` and nothing else: one interaction sequence per bullet, each ≤ ~150 words, the file ≤ ~200 lines. No References section, no member list, no repository URLs: those live in each `component.aide`'s `source`.

```markdown
---
key: audits
name: Audits
description: "Audits the websites of local service businesses and scores them as leads."
intent: >
  A user requests an audit of a business's website and gets back its
  findings and a lead score. The audit runs in the background, so a slow
  crawl never blocks the website, and a job is never lost or run twice to
  any effect.
---

## Strategy

- [audits/web](audits/web) calls the [enqueue-jobs](audits/worker-api#provides/enqueue-jobs) surface of [audits/worker-api](audits/worker-api) to request an audit; worker-api enqueues [audit-website](audits/rabbitmq#provides/audit-website) on [audits/rabbitmq](audits/rabbitmq); [audits/worker](audits/worker) dequeues it, crawls the site and writes the findings to the audits database, which only the worker writes and web reads. A job can arrive twice, so the worker skips a site whose audit is already complete; a job it rejects goes to [audit-website-dead](audits/rabbitmq#provides/audit-website-dead), and nothing retries it on its own.
- [audits/web](audits/web) calls the [enqueue-jobs](audits/worker-api#provides/enqueue-jobs) surface of [audits/worker-api](audits/worker-api) to rescore leads; worker-api enqueues [score-leads](audits/rabbitmq#provides/score-leads) on [audits/rabbitmq](audits/rabbitmq); [audits/worker](audits/worker) dequeues it and writes each lead's score to the audits database. Scoring a lead twice gives the same score, so a repeated job does no harm; a late one only delays the score web shows; a lost one leaves the old score until the next rescore.
```

### `component.aide`

Frontmatter only, no body. The component's key is its folder, so it is not a field.

- `name`: the component's readable name, for people and pages; required. Nothing references it.
- `role`: `project`, `subcomponent` or `queue`. `project` only at the top level, `subcomponent` and `queue` only under a project, directly or inside one of its subcomponents, and nothing under a queue: a queue sits under the project where its definition, the code that declares its channels, is stored.
- `source`: the repository URL the component is built in (for a queue, the repository where its channels are declared). Several components can share one; a subcomponent usually has its project's. It is optional, because a component is in the graph before its repository exists. Leave it out until then, rather than writing an address that does not exist yet.
- `description`: what it does, provides or allows, naming no other component.
- `consumes`: the surfaces it uses, as `<key path>#provides/<key>`; required, may be empty. Never on a `queue`.
- `provides`: what it offers. Each item states its `type`, `surface` or `channel`. A surface has `key` (what references find it by, unique within the component), `description` (what crosses it and what for, naming no component), `kind` (a list from `http`, `websocket`, `grpc`, `files`, `cli`, `mcp`, `other`), `auth` (a list from `none`, `api-key`, `basic`, `bearer`, `session`, `oauth2`, `oidc`, `iam`, `mtls`, `signature`, `one-time-code`, `local-user`, `other`; `none` only alone) and an optional `docs` link; required, may be empty. On a `queue`, every item is a `channel`, with at least one: a queue's channels are its purpose; on any other component, every item is a `surface`. A channel has `key`, `description` (the payload, naming no component), `kind` (a list from `poll`, `listen`), `auth` (as for a surface), `schema` (a link to the published payload schema: an AsyncAPI document or a JSON Schema), and optional `docs` and `deadLettersFrom` (a list of `<queue key path>#provides/<key>`: the channels whose failures this channel receives).
- `enqueues`: the channels it puts messages on, as `<queue key path>#provides/<key>`; optional.
- `dequeues`: the channels it takes messages off, as `<queue key path>#provides/<key>`; optional. Neither `enqueues` nor `dequeues` is ever on a `queue`.
- `publishes`: the packages it publishes for other components' code to include; packages only. Each item has `key`, `description` (what it holds and what for, naming no component), `location` (`<registry>:<name>`, such as `npm:@aidemd-mcp/system-specification-graph-contract`, never a version) and an optional `docs` link; optional. Never on a `queue`.
- `installs`: the published packages its code includes, as `<key path>#publishes/<key>`; optional. Never on a `queue`.

One surface per interface. A package is never a surface: a published one goes in `publishes`. Keys (the system key, component folders, surface, channel and published package keys) are lowercase kebab case; `name` on `system.aide` and `component.aide` is free text.

### Schemas

Each file type, `system.aide` and `component.aide`, has a published JSON Schema (Draft 2020-12) that ships in the contract package `@aidemd-mcp/system-specification-graph-contract`, next to the Zod definitions it is generated from and the types derived from them. AIDE's tools read and write these files with those same definitions, so the schema and the tools never disagree; a release fails when the published contract differs from them. Any project that checks or reads a system specification graph installs the package instead of copying the rules. It is the full description of a file's frontmatter; the field lists above summarize it. It gives every field, which ones are required, their allowed values, and the shape of a `provides` item for each `type`. On every array of objects it marks the field the items are found by with the annotation `"x-aide-key": "key"`; an array of strings needs no mark, because a value is its own key, and the schema itself requires its values to be unique (`uniqueItems`). JSON Schema cannot check what crosses items or files: that a `key` is unique within an array of objects, that a reference resolves, that the item it finds has the right `type`. Those stay in the rules below, and AIDE's reader checks them.

### Graph model

The files are what people write; the graph is what AIDE's reader builds from them. Its types follow the usual graph conventions: JSON Graph Format's nodes and edges, each edge with a `source` and a `target`, and PG-Schema's node and edge types that inherit from base types. It adds ports, as graph layout formats such as Eclipse ELK's do, because an edge here ends at a surface, a channel or a published package, not at a whole component.

- **Node:** identified by its key path. **Component** inherits from it, and its `role` picks the subtype: **Project**, **Subcomponent** or **Queue**.
- **Port:** a named point on a node, found by `<key path>#provides/<key>` or `<key path>#publishes/<key>`. **Surface**, **Channel** and **Published package** inherit from it.
- **Edge:** a `source` node, a `target` port and a `relation`. Every component consume is one. The source is the component whose file holds the item, the target is the item's reference, and the relation is `consumes` (direct: the target must be a surface), `enqueues` or `dequeues` (indirect: the target must be a channel) or `installs` (build-time: the target must be a published package). `deadLettersFrom` is a field of a channel, not an edge.

The files' frontmatter has types of its own, built the same way. Everything a frontmatter path can reach has a key: a field of an object, holding one value or an object, is found by its field name; an item in an array of objects by its `key`; an item in an array of strings by the string itself. Field names are already keys, so only arrays need a rule, and every array in a frontmatter follows the same one: no two items share a key. An item is one of two things:

- **An object** with a `key`, lowercase kebab case. Every object type that sits in an array inherits from this base, **Item**.
- **A string,** which is its own key, whatever it looks like (a reference with `/` and `#` included); only a `key` field must be kebab case.

An array of numbers, of arrays, or of mixed values cannot be keyed, so no frontmatter has one. On these bases:

- **System frontmatter** (`system.aide`): `key`, `name`, `description`, `intent`.
- **Component frontmatter** (`component.aide`): `name`, `role`, an optional `source`, `description`, `provides`. Its `role` picks the subtype. **Project frontmatter** and **Subcomponent frontmatter** add `consumes` (required) and `enqueues`, `dequeues`, `publishes` and `installs` (optional), and their `provides` holds surfaces. **Queue frontmatter** adds nothing, and its `provides` holds channels, at least one.
- **Provides item:** an Item with `type`, `description`, `kind`, `auth`, optional `docs`. Its `type` picks the subtype. A **Surface** takes its `kind` from the surface list. A **Channel** takes its `kind` from `poll` and `listen`, and adds `schema` and an optional `deadLettersFrom`.
- **Publishes item:** an Item with `description`, `location`, optional `docs`.
- **Reference:** a string, `<key path>#<frontmatter path>`. `consumes`, `enqueues`, `dequeues`, `installs` and `deadLettersFrom` are arrays of references; `kind` and `auth` are arrays of their lists' values.

The graph types are built from them. A Component is a Node plus its component frontmatter; a surface or channel in the graph is a Port plus its provides item, and a published package a Port plus its publishes item; and each reference in `consumes`, `enqueues`, `dequeues` or `installs` becomes one Edge, whose `relation` is the name of that field. In the files, an edge is a reference string inside the component that consumes; only the graph holds edges as objects.

The package defines the base types once and builds each AIDE type on them, and the published schemas are generated from those same definitions. A type in a published schema is complete on its own: it repeats its base's fields instead of pointing at its base, so a type validates without its base and inheritance lives in the package's definitions.

## Rules every agent checks

- **An interaction sequence uses only edges that exist.** A sequence that passes through a surface no `consumes` item reaches, or a channel no `enqueues` or `dequeues` item reaches, or one no component provides, is wrong. So is a link whose target finds no component or item.
- **An edge that no sequence uses is suspect.** Either a sequence is missing or the edge is stale.
- **A published package that nothing in the system installs is suspect:** it belongs in the graph only once a component of the system includes it; until then it is the publisher's own documentation.
- **A channel that is enqueued but never dequeued is suspect:** its messages pile up with nobody reading them, unless it is a dead-letter channel kept for review.
- **Every `consumes` item resolves** to a surface its component provides, and **every `enqueues` and `dequeues` item** to a channel its queue provides. Every object in an array has a `key`, unique within its array (the schema marks it; the reader checks it is there and unique); the item a reference finds exists, and the item a reference finds has the `type` its field needs: `surface` for `consumes`, `channel` for `enqueues`, `dequeues` and `deadLettersFrom`. **Every `installs` item resolves** to an item its component publishes. None of these lists names an item of the component it sits in: they are for what other components offer. When a `component.aide` breaks the format, only that file is reported: the component keeps its place in the graph, marked as broken, and a reference to one of its items is checked once the file is fixed.
- **Every `deadLettersFrom` item resolves** to a channel on a queue, never its own channel; no channel is named by two dead-letter channels; and dead letters never loop back to where they came from.
- **Every channel has a component that enqueues it**, or has `deadLettersFrom`, or is raised by infrastructure outside the graph (a database's row changes, a bucket's new-file notifications), as its description says. A channel nothing puts messages on is suspect.
- **Only a queue provides channels, a queue provides nothing but channels, and every queue provides at least one.** A queue consumes, enqueues, dequeues, publishes and installs nothing, so it has no `consumes`, `enqueues`, `dequeues`, `publishes` or `installs`.
- **No node is infrastructure:** no database, file storage, search index or cache. Shared data is told in the interaction sequences.
- **Every component sits under its project.** `project` only at the top level; `subcomponent` and `queue` only under a project, directly or inside one of its subcomponents, at any depth; nothing sits under a queue. Each folder on a component's path has its own `component.aide`, up to its project: `aidemd-supervisor/bridge` needs `aidemd-supervisor`'s. A component under a folder with no `component.aide` has no project to belong to.
- **A system key belongs to exactly one system root.** Any number of app projects name it in their `system`, but no two system roots hold the same key. Where keys are registered and how that is enforced belongs to the brain, not to this doc.
- **The graph holds only what the system's components exchange.** Anything else is the project's own documentation.
- **Settled decisions of the system** go in the system specification project's own `session.aide`, and the durable ones become interaction sequences.

## Who works on it

- **`aide-spec-writer`** drafts `system.aide` and `component.aide` from the orchestrator's interview, as it drafts `.aide` frontmatter for an app.
- **`aide-aligner`**, in a system project, walks the graph: it allows each component's repository for reading, checks every interaction sequence against the component consumes, direct and indirect, and checks each `component.aide` and the system Strategy against that project's own specs (its root intent and module specs). It writes what it finds as a `todo.aide` in the system specification project. It never reads code across repositories; code drift stays each project's own QA.
