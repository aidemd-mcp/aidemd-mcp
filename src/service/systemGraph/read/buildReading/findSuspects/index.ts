import type { Reference } from "@/types/systemGraph/index.js";
import type { Graph, Issue, KnownLists } from "@/types/systemGraph/read/index.js";
import deriveFile from "../shared/deriveFile/index.js";
import toReference from "../shared/toReference/index.js";

/**
 * Finds the suspect items over the ports of the graph: a channel nothing enqueues, a channel that is
 * enqueued but nothing dequeues, and a package nothing installs. A channel with at least one
 * `deadLettersFrom` item is a dead-letter channel and is never suspect. Any edge of the right
 * relation counts as the other half, even one with its own issue. A channel nobody enqueues gets
 * `channel-never-enqueued` only. An item is held back when an unread list could hold the missing
 * half: when any broken component's list for that relation is not known (null), or is known and names
 * the item. Pure.
 */
export default function findSuspects({ graph, knownLists }: { graph: Graph; knownLists: KnownLists[] }): Issue[] {
	const targetsOf = (relation: "enqueues" | "dequeues" | "installs"): Set<Reference> =>
		new Set(graph.edges.filter((edge) => edge.relation === relation).map((edge) => edge.target));
	const enqueued = targetsOf("enqueues");
	const dequeued = targetsOf("dequeues");
	const installed = targetsOf("installs");

	const heldBack = ({ list, item }: { list: keyof KnownLists; item: Reference }): boolean =>
		knownLists.some((known) => {
			const names = known[list];
			return names === null || names.includes(item);
		});

	const issues: Issue[] = [];
	for (const port of graph.ports) {
		const item = toReference({ port });
		const component = port.node;
		const file = deriveFile({ keyPath: component });

		if (!("type" in port)) {
			if (installed.has(item) || heldBack({ list: "installs", item })) continue;
			issues.push({ kind: "suspect", rule: "package-never-installed", file, component, item, message: `Nothing installs ${item}.` });
			continue;
		}
		if (port.type !== "channel") continue;
		if ((port.deadLettersFrom ?? []).length > 0) continue;

		if (!enqueued.has(item)) {
			if (heldBack({ list: "enqueues", item })) continue;
			issues.push({ kind: "suspect", rule: "channel-never-enqueued", file, component, item, message: `Nothing enqueues ${item}.` });
			continue;
		}
		if (dequeued.has(item) || heldBack({ list: "dequeues", item })) continue;
		issues.push({ kind: "suspect", rule: "channel-never-dequeued", file, component, item, message: `${item} is enqueued, but nothing dequeues it.` });
	}

	return issues;
}
