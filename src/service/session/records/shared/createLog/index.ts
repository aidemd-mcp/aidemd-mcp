import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import updateEntry from "@/service/session/records/shared/statusIndex/updateEntry/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import type { BuiltLine } from "@/service/session/records/shared/statusLine/index.js";

/**
 * Creates `events/<logId>.jsonl` holding exactly one line (the built status line) with exclusive
 * create (`wx`), then records its index entry (`closed` for a `closed` line, else `open`) with the
 * file's size. `exists` when another writer made the log first: nothing is written, so a hook and a
 * server racing yield one log with one `started` (brief commitments 32, 26). `failed` on any other
 * error. A failed index write changes nothing. Never throws. Zod-free, because the hook calls it.
 */
export default async function createLog({
	projectKey,
	logId,
	line,
}: {
	projectKey: string;
	logId: string;
	line: BuiltLine;
}): Promise<"created" | "exists" | "failed"> {
	const text = `${JSON.stringify(line)}\n`;
	try {
		const file = resolveSessionLog({ projectKey, sessionId: logId });
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(file, text, { encoding: "utf-8", flag: "wx" });
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EEXIST" ? "exists" : "failed";
	}
	const size = Buffer.byteLength(text, "utf-8");
	await updateEntry({
		projectKey,
		logId,
		entry: line.kind === "closed" ? { status: "closed", closedHow: line.how, size } : { status: "open", size },
	});
	return "created";
}
