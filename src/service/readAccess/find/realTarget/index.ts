import { lstat, realpath } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

/**
 * Gives the real place `path` has or would have: its real path, links followed, or, when it
 * does not exist, the real path of its deepest existing ancestor followed by the part that
 * does not exist. Returns `null` when the path has no real place: a link on the way whose
 * target is missing, or no existing ancestor at all. Only ENOENT and ENOTDIR mean "not
 * there"; any other filesystem error passes up untouched.
 */
export default async function realTarget({ path }: { path: string }): Promise<string | null> {
	try {
		return await realpath(path);
	} catch (err) {
		if (!isNotThere(err)) throw err;
	}

	try {
		await lstat(path);
		return null;
	} catch (err) {
		if (!isNotThere(err)) throw err;
	}

	const parent = dirname(path);
	if (parent === path) return null;

	const real = await realTarget({ path: parent });
	return real === null ? null : join(real, basename(path));
}

function isNotThere(err: unknown): boolean {
	const code = (err as NodeJS.ErrnoException).code;
	return code === "ENOENT" || code === "ENOTDIR";
}
