import { readFile } from "node:fs/promises";
import { schema } from "@/service/session/records/shared/schema/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";

const KIND_MARK = '"orchestration_began"';

/**
 * True when one log holds an `orchestration_began` line (brief commitments 5 and 41): the record
 * that says the session ran /aide. Looks in `events/`, then `archive/`; a missing, unreadable or
 * empty log holds none. Only lines that name the kind are parsed, and each must pass the schema
 * and carry this log's id, so a cut-off or foreign line never counts. An old log's
 * `session_started` line is no record of this kind and counts for nothing. Never throws.
 */
export default async function holdsOrchestrationBegan({
	projectKey,
	logId,
}: {
	projectKey: string;
	logId: string;
}): Promise<boolean> {
	const content = await readLog({ projectKey, logId });
	if (content === null) return false;
	return content.split("\n").some((line) => {
		if (!line.includes(KIND_MARK)) return false;
		try {
			const parsed = schema.safeParse(JSON.parse(line));
			return parsed.success && parsed.data.kind === "orchestration_began" && parsed.data.sessionId === logId;
		} catch {
			return false;
		}
	});
}

/** The log's text from `events/`, else `archive/`; null when neither can be read. */
async function readLog({ projectKey, logId }: { projectKey: string; logId: string }): Promise<string | null> {
	try {
		return await readFile(resolveSessionLog({ projectKey, sessionId: logId }), "utf-8");
	} catch {
		// Not live: try the archive below.
	}
	try {
		return await readFile(resolveArchivedLog({ projectKey, sessionId: logId }), "utf-8");
	} catch {
		return null;
	}
}
