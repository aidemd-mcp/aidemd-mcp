import { stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/**
 * Whether a folder holds an `.aide` folder, which is what makes it a project. A missing path or a
 * path that is not a folder answers false; any other filesystem error passes up untouched.
 */
async function holdsAideFolder(folder: string): Promise<boolean> {
	try {
		return (await stat(join(folder, ".aide"))).isDirectory();
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "ENOENT" || code === "ENOTDIR") return false;
		throw error;
	}
}

/**
 * Find the project an allowed outside path is in.
 *
 * `folder` is the allowed folder (absolute) and `target` an absolute real path inside it, or equal
 * to it. Starting at `target` when it is a folder, or at its parent when it is a file, this walks up
 * toward `folder`, inclusive, and returns the first folder holding an `.aide` folder. When none does
 * it returns `folder`. It never walks above `folder`, so an `.aide` above the allowed folder is
 * never returned.
 *
 * It only stats. A stat error other than ENOENT or ENOTDIR passes up untouched.
 */
export default async function findProjectRoot({ folder, target }: { folder: string; target: string }): Promise<string> {
	const stop = resolve(folder);
	let current = resolve(target);
	if (!(await stat(current)).isDirectory()) current = dirname(current);

	while (current !== stop) {
		if (await holdsAideFolder(current)) return current;
		const parent = dirname(current);
		// Reaching the filesystem root without meeting the allowed folder: stop there, never loop
		if (parent === current) return stop;
		current = parent;
	}
	return stop;
}
