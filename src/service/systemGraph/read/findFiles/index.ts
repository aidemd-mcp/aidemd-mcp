import type { Fault } from "@/types/systemGraph/legacy/index.js";
import { detectAnomalies } from "@/util/classify/index.js";
import scan from "@/util/scan/index.js";

/**
 * Finds the component files of a system documentation project and the system and component
 * files that sit out of place.
 *
 * Walks `root` (every folder except the skipped ones, dot-folders included), keeps the system
 * and component files, and asks `detectAnomalies` which of them are misplaced: the placement
 * rule and its wording stay in `util/classify`. Returns the project-relative POSIX paths of
 * the component files that are in the chain, sorted in code-unit order, and one
 * `misplaced-file` fault per file out of place. The system file itself is not returned: the
 * caller reads `.aide/system.aide` by its one place. Reads folders and file heads only.
 */
export default async function findFiles({
	root,
}: {
	root: string;
}): Promise<{ components: string[]; faults: Fault[] }> {
	const { files } = await scan(root, undefined, true);
	const kept = files.filter((file) => file.type === "system" || file.type === "component");

	const warnings = await detectAnomalies(kept, root);
	const faults: Fault[] = warnings
		.filter((warning) => warning.kind === "misplaced-spec")
		.map((warning) => ({ file: warning.path, rule: "misplaced-file", message: warning.message }));

	const misplaced = new Set(faults.map((fault) => fault.file));
	const components = kept
		.filter((file) => file.type === "component" && !misplaced.has(file.relativePath))
		.map((file) => file.relativePath)
		.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

	return { components, faults };
}
