import { key } from "@/schemas/systemGraph/index.js";
import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, Issue } from "@/types/systemGraph/read/index.js";
import deriveFile from "../shared/deriveFile/index.js";

/**
 * Checks the folders the components sit in. Every folder on every component's path is taken once:
 * a last segment the `key` schema refuses is `invalid-folder-key`, and a folder with no node is
 * `missing-component-file`, filed where its `component.aide` belongs. At most one issue of each rule
 * per folder, however many components sit below it. Pure.
 */
export default function checkFolders({ nodes }: { nodes: (ComponentNode | BrokenNode)[] }): Issue[] {
	const known = new Set(nodes.map((node) => node.keyPath));
	const seen = new Set<string>();
	const issues: Issue[] = [];

	for (const node of nodes) {
		const segments = node.keyPath.split("/");
		for (let depth = 1; depth <= segments.length; depth++) {
			const keyPath = segments.slice(0, depth).join("/");
			if (seen.has(keyPath)) continue;
			seen.add(keyPath);
			const file = deriveFile({ keyPath });

			const name = segments[depth - 1]!;
			const parsed = key.safeParse(name);
			if (!parsed.success) {
				issues.push({
					kind: "broken-rule",
					rule: "invalid-folder-key",
					file,
					component: keyPath,
					message: `Component folder ${name} ${parsed.error.issues[0]!.message}.`,
				});
			}
			if (!known.has(keyPath)) {
				issues.push({
					kind: "broken-rule",
					rule: "missing-component-file",
					file,
					component: keyPath,
					message: `${keyPath} is on another component's path but has no component.aide.`,
				});
			}
		}
	}

	return issues;
}
