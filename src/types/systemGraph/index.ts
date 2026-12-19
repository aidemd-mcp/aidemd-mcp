/**
 * The system specification graph's types, one per public schema under the same name with a
 * capital letter, each what its schema hands back after parsing. A new schema gets its type here.
 */
import type * as z from "zod";
import type * as schemas from "@/schemas/systemGraph/index.js";

// What people write.
/** The frontmatter of `system.aide`. */
export type System = z.output<typeof schemas.system>;
/** The frontmatter of `component.aide`: a project, a subcomponent or a queue. */
export type Component = z.output<typeof schemas.component>;
/** The frontmatter of a project component, the top level of a system. */
export type Project = z.output<typeof schemas.project>;
/** The frontmatter of a subcomponent, a component under a project. */
export type Subcomponent = z.output<typeof schemas.subcomponent>;
/** The frontmatter of a queue, a medium that provides channels. */
export type Queue = z.output<typeof schemas.queue>;
/** The fields every `component.aide` frontmatter shares. */
export type ComponentBase = z.output<typeof schemas.componentBase>;

// What a component provides.
/** A provides item: a surface or a channel. */
export type ProvidesItem = z.output<typeof schemas.providesItem>;
/** The fields a surface and a channel share. */
export type ProvidesItemBase = z.output<typeof schemas.providesItemBase>;
/** A reference to a provides item. */
export type ProvidesReference = z.output<typeof schemas.providesReference>;
/** A surface a component provides: something another component calls, reads or writes directly. */
export type Surface = z.output<typeof schemas.surface>;
/** One kind a surface can be. */
export type SurfaceKind = z.output<typeof schemas.surfaceKind>;
/** A channel a queue provides: a job or event type that components put messages on and take off. */
export type Channel = z.output<typeof schemas.channel>;
/** One kind a channel can be. */
export type ChannelKind = z.output<typeof schemas.channelKind>;

// What a component publishes.
/** A package a component publishes for other components' code to include. */
export type PublishesItem = z.output<typeof schemas.publishesItem>;
/** A reference to a publishes item. */
export type PublishesReference = z.output<typeof schemas.publishesReference>;
/** Where a published package is found: a registry and a package name, never a version. */
export type Location = z.output<typeof schemas.location>;

// Auth and source.
/** The whole `auth` list of a provides item. For one method, see `AuthMethod`. */
export type Auth = z.output<typeof schemas.auth>;
/** One way a caller proves itself to a surface. */
export type AuthMethod = z.output<typeof schemas.authMethod>;
/** Where a component's code lives: a repository URL. */
export type Source = z.output<typeof schemas.source>;

// The graph.
/** A node of the graph, identified by its key path. */
export type Node = z.output<typeof schemas.node>;
/** A component of the graph: a node carrying every field of its `component.aide` frontmatter. */
export type ComponentNode = z.output<typeof schemas.componentNode>;
/** A named point on a node: an item plus the key path of the node that owns it. */
export type Port = z.output<typeof schemas.port>;
/** A surface of the graph: a port carrying every field of a surface. */
export type SurfacePort = z.output<typeof schemas.surfacePort>;
/** A channel of the graph: a port carrying every field of a channel. */
export type ChannelPort = z.output<typeof schemas.channelPort>;
/** A published package of the graph: a port carrying every field of a publishes item. */
export type PublishesPort = z.output<typeof schemas.publishesPort>;
/** An edge of the graph: `consumes`, `enqueues`, `dequeues` or `installs`. */
export type Edge = z.output<typeof schemas.edge>;
/** The fields every edge shares: a source node, a target and the relation's name. */
export type EdgeBase = z.output<typeof schemas.edgeBase>;
/** A direct edge from a component to a surface it uses. */
export type ConsumesEdge = z.output<typeof schemas.consumesEdge>;
/** An edge from a component to a channel it puts messages on. */
export type EnqueuesEdge = z.output<typeof schemas.enqueuesEdge>;
/** An edge from a component to a channel it takes messages off. */
export type DequeuesEdge = z.output<typeof schemas.dequeuesEdge>;
/** An edge from a component to a package it includes. */
export type InstallsEdge = z.output<typeof schemas.installsEdge>;

// Shared values.
/** A key: lowercase letters and digits, words joined by single hyphens. */
export type Key = z.output<typeof schemas.key>;
/** A key path: keys joined by `/`, naming a component by its place in the folder tree. */
export type KeyPath = z.output<typeof schemas.keyPath>;
/** The base every object in a list extends: an object named by its `key`. */
export type Item = z.output<typeof schemas.item>;
/** A reference: a key path, `#`, then a frontmatter path of one or more steps. */
export type Reference = z.output<typeof schemas.reference>;
/** A link to documentation or to a schema: an http or https URL. */
export type Link = z.output<typeof schemas.link>;
/** A string holding at least one non-whitespace character. */
export type Text = z.output<typeof schemas.text>;
