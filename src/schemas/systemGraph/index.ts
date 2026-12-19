/**
 * The system specification graph, as zod schemas. Each definition is the one
 * source its type derives from (in `src/types/systemGraph`) and its published JSON
 * Schema is emitted from (by the schema generator), so every reader, writer and
 * checker validates against the same thing.
 *
 * - What people write: `system` is the frontmatter of system.aide, and `component` the
 *   frontmatter of component.aide, a union on `type` of `project`, `subcomponent` and
 *   `queue`, all three built on `componentBase`.
 * - What a component offers: `providesItem` (a `surface` or a `channel`, on
 *   `providesItemBase`, with their kinds) and `providesReference`, a pointer to one.
 * - What a component publishes: `publishesItem`, its `location` and `publishesReference`.
 * - Shared values: `auth` and its `authMethod`, `source`, the `key` and `keyPath`
 *   patterns, `item`, `reference`, `link` and `text`. The list helper that builds every
 *   frontmatter array is internal and not exported.
 * - What is built from them: the graph. `node` and `componentNode`, `port` with the
 *   surface, channel and publishes ports, and `edge` with the consumes, enqueues,
 *   dequeues and installs edges.
 *
 * The older model lives in `./legacy/`, behind its own index, and is not exported
 * here.
 */

// What people write.
export { default as system } from "./system/index.js";
export { default as component } from "./component/index.js";
export { default as project } from "./component/project/index.js";
export { default as subcomponent } from "./component/subcomponent/index.js";
export { default as queue } from "./component/queue/index.js";
export { default as componentBase } from "./component/base/index.js";

// What a component provides.
export { default as providesItem } from "./component/provides/index.js";
export { default as providesItemBase } from "./component/provides/base/index.js";
export { default as providesReference } from "./component/provides/reference/index.js";
export { default as surface } from "./component/provides/surface/index.js";
export { default as surfaceKind } from "./component/provides/surface/kind/index.js";
export { default as channel } from "./component/provides/channel/index.js";
export { default as channelKind } from "./component/provides/channel/kind/index.js";

// What a component publishes.
export { default as publishesItem } from "./component/publishes/index.js";
export { default as publishesReference } from "./component/publishes/reference/index.js";
export { default as location } from "./component/publishes/location/index.js";

// Auth and source.
export { default as auth } from "./component/provides/auth/index.js";
export { default as authMethod } from "./component/provides/auth/method/index.js";
export { default as source } from "./component/source/index.js";

// The graph built from them.
export { default as node } from "./node/index.js";
export { default as componentNode } from "./node/component/index.js";
export { default as port } from "./port/index.js";
export { default as surfacePort } from "./port/surface/index.js";
export { default as channelPort } from "./port/channel/index.js";
export { default as publishesPort } from "./port/publishes/index.js";
export { default as edge } from "./edge/index.js";
export { default as edgeBase } from "./edge/base/index.js";
export { default as consumesEdge } from "./edge/consumes/index.js";
export { default as enqueuesEdge } from "./edge/enqueues/index.js";
export { default as dequeuesEdge } from "./edge/dequeues/index.js";
export { default as installsEdge } from "./edge/installs/index.js";

// Shared values.
export { default as key } from "./shared/key/index.js";
export { default as keyPath } from "./component/keyPath/index.js";
export { default as item } from "./shared/item/index.js";
export { default as reference } from "./edge/base/reference/index.js";
export { default as link } from "./component/shared/link/index.js";
export { default as text } from "./shared/text/index.js";
