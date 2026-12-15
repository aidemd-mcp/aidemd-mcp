import { realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import isInside from "../../shared/isInside/index.js";

/**
 * Settles what a path asked for an allow is, against the current project. `path` is resolved
 * against `projectRoot` (an absolute path is taken as given) and both are reduced to their real
 * paths, so a link is never the answer. Answers `not-a-folder` when nothing is there or it is not
 * a directory, `inside-project` when the folder is the project root or below it, `contains-project`
 * when the project root lies strictly below the folder (its parent, any ancestor, the filesystem
 * root), and otherwise `folder` with the real path to keep. Any other filesystem error passes up.
 */
export default async function locateFolder({
	projectRoot,
	path,
}: {
	projectRoot: string;
	path: string;
}): Promise<
	| { kind: "folder"; folder: string }
	| { kind: "not-a-folder" }
	| { kind: "inside-project" }
	| { kind: "contains-project" }
> {
	const realRoot = await realpath(projectRoot);
	let realTarget: string;
	try {
		realTarget = await realpath(resolve(projectRoot, path));
	} catch (err) {
		const code = (err as NodeJS.ErrnoException).code;
		if (code === "ENOENT" || code === "ENOTDIR") return { kind: "not-a-folder" };
		throw err;
	}
	if (!(await stat(realTarget)).isDirectory()) return { kind: "not-a-folder" };
	if (isInside({ folder: realRoot, path: realTarget })) return { kind: "inside-project" };
	if (isInside({ folder: realTarget, path: realRoot })) return { kind: "contains-project" };
	return { kind: "folder", folder: realTarget };
}
