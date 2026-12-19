import { key } from "@/schemas/systemGraph/index.js";
import type { MisplacedFile, UnreadableFolder } from "@/types/systemGraph/read/index.js";
import { detectAnomalies } from "@/util/classify/index.js";
import scan from "@/util/scan/index.js";
import isFileError from "../shared/isFileError/index.js";

/**
 * Finds the component files of a system specification project and the system and component
 * files that sit out of place.
 *
 * Walks `root` (every folder except the skipped ones, dot-folders included), keeps the system
 * and component files, and asks `detectAnomalies` which of them are misplaced: the placement
 * rule and its wording stay in `util/classify`. A folder of the skipped kinds is still walked
 * when it sits directly inside a folder named `component` and its name is a key, because a
 * component can be named `build`, `dist` or `coverage`; `node_modules` and `.git` never are.
 * Returns the project-relative POSIX paths of the component files that are in the chain, sorted
 * in code-unit order, and the files out of place as `MisplacedFile`s, sorted by path in
 * code-unit order, each with its type and the wording `util/classify` gives. A folder the
 * filesystem refused to list comes back as an `UnreadableFolder` (its path and the error code),
 * sorted by path in code-unit order, since nothing in it was read. The system file itself is not
 * returned: the caller reads `.aide/system.aide` by its one place. Reads folders and file heads
 * only.
 *
 * Throws the refusal as it came when the root itself cannot be listed, and any refusal that is not
 * a filesystem failure; the caller decides what that means.
 */
export default async function findFiles({
	root,
}: {
	root: string;
}): Promise<{ components: string[]; misplaced: MisplacedFile[]; unreadableFolders: UnreadableFolder[] }> {
	const { files, refusedFolders } = await scan(root, undefined, true, { keep: isComponentKeyFolder });
	const unreadableFolders = refusedFolders
		.map(({ path, error }): UnreadableFolder => {
			if (path === "" || !isFileError(error)) throw error;
			return { path, code: error.code };
		})
		.sort((a, b) => byCodeUnit(a.path, b.path));
	const kept = files.filter((file) => file.type === "system" || file.type === "component");

	const warnings = await detectAnomalies(kept, root);
	const messages = new Map(warnings.filter((warning) => warning.kind === "misplaced-spec").map((warning) => [warning.path, warning.message]));

	const misplaced: MisplacedFile[] = kept
		.flatMap((file) => {
			const message = messages.get(file.relativePath);
			return message !== undefined && (file.type === "system" || file.type === "component")
				? [{ path: file.relativePath, type: file.type, message }]
				: [];
		})
		.sort((a, b) => byCodeUnit(a.path, b.path));

	const components = kept
		.filter((file) => file.type === "component" && !messages.has(file.relativePath))
		.map((file) => file.relativePath)
		.sort(byCodeUnit);

	return { components, misplaced, unreadableFolders };
}

/** True for a folder that sits directly inside a folder named `component` and is named as a key: a component's own folder. */
function isComponentKeyFolder(folder: string): boolean {
	const names = folder.split("/");
	return names.length >= 2 && names[names.length - 2] === "component" && key.safeParse(names[names.length - 1]).success;
}

/** Orders two strings by code unit, so the same project always reads the same on every machine. */
function byCodeUnit(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}
