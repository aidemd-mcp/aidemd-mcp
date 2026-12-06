import { appendFile, stat } from "node:fs/promises";
import updateEntry from "@/service/session/records/shared/statusIndex/updateEntry/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import type { BuiltLine } from "@/service/session/records/shared/statusLine/index.js";

/**
 * Appends one built line to a log with one `appendFile` call, then updates the log's index entry,
 * never the index first (brief commitments 16, 26). The entry carries the new status (a `closed`
 * line closes, `started` and `reopened` open) and the file's new size, and is written only when that
 * size is exactly the size before plus this line: when another writer appended meanwhile the entry
 * is left stale, and the next read's stamp check rescans the log. A line of another kind
 * (`cleared`, `compacted`) is appended with no index update. Returns whether the line landed; an
 * index failure changes nothing. Never throws. Zod-free, because the hook calls it.
 */
export default async function appendStatus({
	projectKey,
	logId,
	line,
}: {
	projectKey: string;
	logId: string;
	line: BuiltLine;
}): Promise<boolean> {
	const text = `${JSON.stringify(line)}\n`;
	let file: string;
	let before: number;
	try {
		file = resolveSessionLog({ projectKey, sessionId: logId });
		before = await sizeOf(file);
		await appendFile(file, text, "utf-8");
	} catch {
		return false;
	}

	if (line.kind === "cleared" || line.kind === "compacted") return true;
	const after = await sizeOf(file);
	if (before < 0 || after !== before + Buffer.byteLength(text, "utf-8")) return true;
	await updateEntry({
		projectKey,
		logId,
		entry:
			line.kind === "closed"
				? { status: "closed", closedHow: line.how, size: after }
				: { status: "open", size: after },
	});
	return true;
}

/** The file's size, 0 when it does not exist yet, -1 when it cannot be read. */
async function sizeOf(file: string): Promise<number> {
	try {
		return (await stat(file)).size;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "ENOENT" ? 0 : -1;
	}
}
