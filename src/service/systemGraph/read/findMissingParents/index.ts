import type { Fault, GraphComponent } from "@/types/systemGraph/legacy/index.js";

/**
 * Find every ancestor path that has no component of its own: "Every component sits under a component".
 * One `missing-parent` fault per missing ancestor, filed against the first component below it in path
 * order (code-unit order), so two children under one missing parent give one fault. Pure: it reads nothing.
 */
export default function findMissingParents({ components }: { components: GraphComponent[] }): Fault[] {
	const known = new Set(components.map((component) => component.path));
	const reported = new Set<string>();
	const faults: Fault[] = [];
	const ordered = [...components].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

	for (const component of ordered) {
		const segments = component.path.split("/");
		for (let depth = 1; depth < segments.length; depth++) {
			const ancestor = segments.slice(0, depth).join("/");
			if (known.has(ancestor) || reported.has(ancestor)) continue;
			reported.add(ancestor);
			faults.push({
				file: component.file,
				rule: "missing-parent",
				message: `Component ${component.path} sits under ${ancestor}, which has no component.aide.`,
				component: component.path,
			});
		}
	}

	return faults;
}
