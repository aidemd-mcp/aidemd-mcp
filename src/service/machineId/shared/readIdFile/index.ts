import { readFile } from "node:fs/promises";
import retryLocked from "@/util/retryLocked/index.js";
import isSystemError from "@/service/machineId/shared/isSystemError/index.js";
import parseIdText from "@/service/machineId/shared/parseIdText/index.js";

/**
 * Reads the machine id file and says what is in it: `missing` when there is no
 * file yet (the one expected outcome), `valid` with the id when it holds exactly
 * one UUID, `broken` when it holds anything else. A Windows process briefly
 * holding the file is retried, not a failure. Never writes; every other
 * filesystem error passes up untouched for the orchestrator to name.
 */
export default async function readIdFile({
	file,
}: {
	file: string;
}): Promise<{ kind: "missing" } | { kind: "valid"; id: string } | { kind: "broken" }> {
	let text: string;
	try {
		text = await retryLocked({ run: () => readFile(file, "utf8") });
	} catch (error) {
		if (isSystemError(error) && error.code === "ENOENT") return { kind: "missing" };
		throw error;
	}
	const id = parseIdText({ text });
	return id === null ? { kind: "broken" } : { kind: "valid", id };
}
