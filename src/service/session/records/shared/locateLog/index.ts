import { mkdir, rename, stat } from "node:fs/promises";
import path from "node:path";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";

/**
 * Where one session's log is: `live` when `events/<logId>.jsonl` exists, `archived` when only
 * `archive/<logId>.jsonl` does, else `missing` (also for an id or key that is not safe). With
 * `restore: true` an archived log is first renamed back into `events/` and reported `live`, the
 * same move `restore` does without its checks (brief commitment 32); a move that fails leaves it
 * reported `archived`. Never throws. Zod-free, because the hook calls it.
 */
export default async function locateLog({
	projectKey,
	logId,
	restore,
}: {
	projectKey: string;
	logId: string;
	restore?: boolean;
}): Promise<"live" | "archived" | "missing"> {
	let live: string;
	let archived: string;
	try {
		live = resolveSessionLog({ projectKey, sessionId: logId });
		archived = resolveArchivedLog({ projectKey, sessionId: logId });
	} catch {
		return "missing";
	}
	if (await isFile(live)) return "live";
	if (!(await isFile(archived))) return "missing";
	if (restore !== true) return "archived";
	try {
		await mkdir(path.dirname(live), { recursive: true });
		await rename(archived, live);
		return "live";
	} catch {
		return "archived";
	}
}

/** True when `file` exists and is a regular file. */
async function isFile(file: string): Promise<boolean> {
	try {
		return (await stat(file)).isFile();
	} catch {
		return false;
	}
}
