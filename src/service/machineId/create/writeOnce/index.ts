import { randomUUID } from "node:crypto";
import { link, rm, writeFile } from "node:fs/promises";
import retryLocked from "@/util/retryLocked/index.js";
import isSystemError from "@/service/machineId/shared/isSystemError/index.js";

/**
 * Puts `id` (no line ending, nothing else) into `file` only when `file` does not
 * exist, and never writes over one. The id goes to a temporary file in the same
 * folder first, then is hard-linked to `file`: the link refuses when `file`
 * already exists, so the id file appears whole or not at all, and of two
 * processes writing at once exactly one link succeeds. `written: false` means
 * `file` was already there (another process won); it is left as it is. Every
 * other filesystem error passes up untouched, and the temporary file is removed
 * on every path.
 */
export default async function writeOnce({ file, id }: { file: string; id: string }): Promise<{ written: boolean }> {
	const temporary = `${file}.${randomUUID()}.tmp`;
	try {
		await writeFile(temporary, id, { encoding: "utf8", flag: "wx" });
		await retryLocked({ run: () => link(temporary, file) });
		return { written: true };
	} catch (error) {
		if (isSystemError(error) && error.code === "EEXIST") return { written: false };
		throw error;
	} finally {
		await rm(temporary, { force: true });
	}
}
