import type { ChannelPort, ComponentNode, Edge, PublishesPort, SurfacePort } from "@/types/systemGraph/index.js";
import type { BrokenNode, BrokenSystem, Graph, SystemIntent } from "@/types/systemGraph/read/index.js";

/**
 * Builds the graph from the parsed system and every parsed component. Nodes are sorted by key path in
 * code-unit order. Ports follow node order, then `provides` and `publishes` in file order; edges
 * follow node order, then `consumes`, `enqueues`, `dequeues` and `installs`, each in file order. A
 * broken node has no ports and no edges, and no edge is dropped for any other reason: whether a target
 * resolves is for `checkReferences`. Pure, and the input is not changed.
 */
export default function buildGraph({
	system,
	nodes,
}: {
	system: SystemIntent | BrokenSystem;
	nodes: (ComponentNode | BrokenNode)[];
}): Graph {
	const sorted = [...nodes].sort((a, b) => (a.keyPath < b.keyPath ? -1 : a.keyPath > b.keyPath ? 1 : 0));
	const ports: (SurfacePort | ChannelPort | PublishesPort)[] = [];
	const edges: Edge[] = [];

	for (const node of sorted) {
		if ("broken" in node) continue;
		for (const item of node.provides) ports.push({ node: node.keyPath, ...item });
		if (!("publishes" in node)) continue;
		for (const item of node.publishes ?? []) ports.push({ node: node.keyPath, ...item });
	}

	for (const node of sorted) {
		if ("broken" in node || !("consumes" in node)) continue;
		const source = node.keyPath;
		for (const target of node.consumes) edges.push({ source, target, relation: "consumes" });
		for (const target of node.enqueues ?? []) edges.push({ source, target, relation: "enqueues" });
		for (const target of node.dequeues ?? []) edges.push({ source, target, relation: "dequeues" });
		for (const target of node.installs ?? []) edges.push({ source, target, relation: "installs" });
	}

	return { system, nodes: sorted, ports, edges };
}
