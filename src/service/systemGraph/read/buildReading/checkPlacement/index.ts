import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, Issue } from "@/types/systemGraph/read/index.js";
import deriveFile from "../shared/deriveFile/index.js";

/**
 * Checks where each component sits, judging it against the node directly above it: projects sit only
 * at the top level (`nested-project`), only projects sit there (`outside-project`), and nothing sits
 * under a queue (`under-queue`). A broken node is not judged on its own role, and a node is not judged
 * on a broken parent's role, but a broken node under a readable queue is still `under-queue`. A
 * component deeper under a queue is not reported again, because the one directly under it already is,
 * and a project under a queue gets both of its issues. Pure.
 */
export default function checkPlacement({ nodes }: { nodes: (ComponentNode | BrokenNode)[] }): Issue[] {
	const byKeyPath = new Map(nodes.map((node) => [node.keyPath, node]));
	const issues: Issue[] = [];

	for (const node of nodes) {
		const segments = node.keyPath.split("/");
		const file = deriveFile({ keyPath: node.keyPath });
		const component = node.keyPath;

		if (!("broken" in node)) {
			if (node.role === "project" && segments.length > 1) {
				issues.push({
					kind: "broken-rule",
					rule: "nested-project",
					file,
					component,
					message: `${component} is a project, and projects sit only at the top level.`,
				});
			}
			if (node.role !== "project" && segments.length === 1) {
				issues.push({
					kind: "broken-rule",
					rule: "outside-project",
					file,
					component,
					message: `${component} is a ${node.role}, and only projects sit at the top level.`,
				});
			}
		}

		const parent = byKeyPath.get(segments.slice(0, -1).join("/"));
		if (parent !== undefined && !("broken" in parent) && parent.role === "queue") {
			issues.push({
				kind: "broken-rule",
				rule: "under-queue",
				file,
				component,
				message: `${component} sits under the queue ${parent.keyPath}, and nothing sits under a queue.`,
			});
		}
	}

	return issues;
}
