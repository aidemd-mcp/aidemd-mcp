import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { ProjectType } from "@/types/index.js";

/**
 * The one answer to "is this an app or a system documentation project?", shared by the health
 * check, the tree map, scaffolding, project info and install so none of them re-derives the rule.
 *
 * The rule: "system" exactly when the project's .aide folder holds system.aide, a regular file;
 * otherwise "app". Only the file's existence is read, never its content, so a malformed
 * system.aide still makes a system project (validate reports the malformation).
 *
 * Throws only on an unexpected filesystem error (permissions, I/O): the answer decides what may
 * be scaffolded, so an unreadable root must not pass for an app.
 */
export default async function readProjectType({ root }: { root: string }): Promise<ProjectType> {
	try {
		const entry = await stat(join(root, ".aide", "system.aide"));
		return entry.isFile() ? "system" : "app";
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "ENOENT" || code === "ENOTDIR") return "app";
		throw error;
	}
}
