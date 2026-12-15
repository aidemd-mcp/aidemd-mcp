import { realpath } from "node:fs/promises";

/**
 * Resolves `path` to its real path, links followed. Returns `null` when nothing is there
 * to read: the path, or a part of it, does not exist (`ENOENT`) or a file stands where a
 * folder was expected (`ENOTDIR`). Any other filesystem error passes up untouched.
 */
export default async function realTarget({ path }: { path: string }): Promise<string | null> {
	try {
		return await realpath(path);
	} catch (err) {
		const code = (err as NodeJS.ErrnoException).code;
		if (code === "ENOENT" || code === "ENOTDIR") return null;
		throw err;
	}
}
