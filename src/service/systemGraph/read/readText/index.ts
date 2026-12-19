import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SourceFile } from "@/types/systemGraph/read/index.js";
import isFileError from "../shared/isFileError/index.js";

/**
 * Reads one file of a project as UTF-8. `path` is project-relative with `/`, and comes back as given.
 * A filesystem failure (`isFileError`) is data: `{ path, unreadable: code }` with the error's code, so
 * one bad file never stops the reading. Any other rejection is not a filesystem failure and passes up
 * untouched. It only reads.
 */
export default async function readText({ root, path }: { root: string; path: string }): Promise<SourceFile> {
	try {
		return { path, text: await readFile(join(root, path), "utf8") };
	} catch (err) {
		if (!isFileError(err)) throw err;
		return { path, unreadable: err.code };
	}
}
