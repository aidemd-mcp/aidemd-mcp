import type { ChannelPort, Reference } from "@/types/systemGraph/index.js";
import type { Graph, Issue } from "@/types/systemGraph/read/index.js";
import deriveFile from "../shared/deriveFile/index.js";
import toReference from "../shared/toReference/index.js";

/** True when following `deadLettersFrom` from `start` comes back to `goal`; `byReference` holds the channels of the graph. */
function leadsBack({ start, goal, byReference }: { start: Reference; goal: Reference; byReference: Map<Reference, ChannelPort> }): boolean {
	const visited = new Set<Reference>();
	const pending = [start];
	for (let reference = pending.pop(); reference !== undefined; reference = pending.pop()) {
		if (reference === goal) return true;
		if (visited.has(reference)) continue;
		visited.add(reference);
		pending.push(...(byReference.get(reference)?.deadLettersFrom ?? []));
	}
	return false;
}

/**
 * Checks the dead-letter rules over the channels of the graph. A channel naming itself is
 * `dead-letters-from-itself`. A channel two others name is `dead-lettered-twice`, reported on each of
 * the two, and it counts only when the named reference is a channel a readable queue provides, never
 * a channel naming itself and never an item of a broken component (its items are not known until its
 * file is fixed, so a reference into it is not reported). A channel whose named channel's own dead letters
 * lead back to it is `dead-letter-loop`, reported on every channel of the loop; a channel naming itself
 * is not a loop. Pure.
 */
export default function checkDeadLetters({ graph }: { graph: Graph }): Issue[] {
	const channels = graph.ports.filter((port): port is ChannelPort => "type" in port && port.type === "channel");
	const byReference = new Map(channels.map((port) => [toReference({ port }), port]));
	const issues: Issue[] = [];

	const namers = new Map<Reference, Reference[]>();
	for (const port of channels) {
		const item = toReference({ port });
		for (const reference of port.deadLettersFrom ?? []) {
			if (reference === item) continue;
			if (!byReference.has(reference)) continue;
			namers.set(reference, [...(namers.get(reference) ?? []), item]);
		}
	}

	for (const port of channels) {
		const item = toReference({ port });
		const component = port.node;
		const file = deriveFile({ keyPath: component });

		for (const reference of port.deadLettersFrom ?? []) {
			if (reference === item) {
				issues.push({
					kind: "broken-rule",
					rule: "dead-letters-from-itself",
					file,
					component,
					item,
					message: `${item} names itself in deadLettersFrom.`,
				});
				continue;
			}

			const others = (namers.get(reference) ?? []).filter((other) => other !== item);
			if (others.length > 0) {
				issues.push({
					kind: "broken-rule",
					rule: "dead-lettered-twice",
					file,
					component,
					item,
					reference,
					message: `${item} takes dead letters from ${reference}, and so does ${others.join(", ")}.`,
				});
			}

			if (leadsBack({ start: reference, goal: item, byReference })) {
				issues.push({
					kind: "broken-rule",
					rule: "dead-letter-loop",
					file,
					component,
					item,
					reference,
					message: `${item} takes dead letters from ${reference}, whose deadLettersFrom leads back to ${item}.`,
				});
			}
		}
	}

	return issues;
}
