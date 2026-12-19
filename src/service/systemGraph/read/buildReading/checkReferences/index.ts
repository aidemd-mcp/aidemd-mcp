import type { ChannelPort, Edge, KeyPath, PublishesPort, Reference, SurfacePort } from "@/types/systemGraph/index.js";
import type { Graph, Issue, UnreadableFolder } from "@/types/systemGraph/read/index.js";
import deriveFile from "../shared/deriveFile/index.js";
import toReference from "../shared/toReference/index.js";

/** One reference found in a file: an edge's target, or an item of a channel's `deadLettersFrom`. */
type Mention =
	| { component: KeyPath; field: Edge["relation"]; reference: Reference }
	| { component: KeyPath; field: "deadLettersFrom"; item: Reference; reference: Reference };

/**
 * Judges one mention and gives the first rule it breaks, or null. An edge naming an item of its own
 * component is `reference-to-own-item`; a channel naming itself is left to `checkDeadLetters`. Then
 * no such component (null when that component's file would sit in a folder that could not be listed,
 * since it may exist), a broken target (null: its items are not known yet), no such item and the wrong
 * type of item, in that order. A message begins with the owner of the field: the channel's reference
 * for `deadLettersFrom` (so two channels of one queue read differently), the component's key path
 * for every other field.
 */
function judgeMention({
	mention,
	nodes,
	ports,
	unlisted,
}: {
	mention: Mention;
	nodes: Map<KeyPath, Graph["nodes"][number]>;
	ports: Map<Reference, SurfacePort | ChannelPort | PublishesPort>;
	unlisted: string[];
}): Issue | null {
	const { component, field, reference } = mention;
	const hash = reference.indexOf("#");
	const target = reference.slice(0, hash);
	const file = deriveFile({ keyPath: component });
	const owner = mention.field === "deadLettersFrom" ? mention.item : component;

	if (mention.field === "deadLettersFrom" && reference === mention.item) return null;
	if (mention.field !== "deadLettersFrom" && target === component) {
		return {
			kind: "broken-rule",
			rule: "reference-to-own-item",
			file,
			message: `${component}'s ${field} names its own item ${reference}; it lists only what other components offer.`,
			...mention,
		};
	}

	const node = nodes.get(target);
	if (node === undefined) {
		const where = deriveFile({ keyPath: target });
		if (unlisted.some((folder) => where.startsWith(`${folder}/`))) return null;
		return {
			kind: "broken-rule",
			rule: "reference-to-missing-component",
			file,
			message: `${owner}'s ${field} names ${reference}, but there is no component ${target}.`,
			...mention,
		};
	}
	if ("broken" in node) return null;

	const port = ports.get(reference);
	if (port === undefined) {
		const list = reference.slice(hash + 1).split("/")[0];
		return {
			kind: "broken-rule",
			rule: "reference-to-missing-item",
			file,
			message: `${owner}'s ${field} names ${reference}, but ${target} ${list} no such item.`,
			...mention,
		};
	}

	const found = "type" in port ? port.type : "package";
	const needed = { consumes: "surface", enqueues: "channel", dequeues: "channel", deadLettersFrom: "channel", installs: "package" }[field];
	if (found === needed) return null;
	return {
		kind: "broken-rule",
		rule: "reference-to-wrong-type",
		file,
		message: `${owner}'s ${field} names ${reference}, which is a ${found}; it needs a ${needed}.`,
		...mention,
	};
}

/**
 * Checks that every reference resolves: every edge, and every `deadLettersFrom` item of every
 * channel. Each is reported for the first rule it breaks and no other: its own item, no such
 * component, no such item, wrong type. A reference into a broken component is never reported,
 * because the component exists and its items are not known until its file is fixed. Neither is a
 * reference to a missing component whose file would sit inside a folder that could not be listed,
 * since it may exist there; folder names are compared whole, so `a/bc` is not inside `a/b`. Pure.
 */
export default function checkReferences({ graph, unreadableFolders }: { graph: Graph; unreadableFolders: UnreadableFolder[] }): Issue[] {
	const unlisted = unreadableFolders.map(({ path }) => path);
	const nodes = new Map(graph.nodes.map((node) => [node.keyPath, node]));
	const ports = new Map(graph.ports.map((port) => [toReference({ port }), port]));
	const mentions: Mention[] = [
		...graph.edges.map(({ source, target, relation }): Mention => ({ component: source, field: relation, reference: target })),
		...graph.ports.flatMap((port): Mention[] => {
			if (!("type" in port) || port.type !== "channel") return [];
			const item = toReference({ port });
			return (port.deadLettersFrom ?? []).map((reference): Mention => ({ component: port.node, field: "deadLettersFrom", item, reference }));
		}),
	];

	return mentions.flatMap((mention) => judgeMention({ mention, nodes, ports, unlisted }) ?? []);
}
