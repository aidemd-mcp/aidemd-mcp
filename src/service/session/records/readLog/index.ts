import readLiveness from "@/service/session/records/readLiveness/index.js";
import readSessionLog from "@/service/session/records/shared/readSessionLog/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import type { SessionLog } from "@/service/session/records/types/index.js";

/**
 * Reads one session log by its id, from `events/` and then `archive/`, and judges its liveness
 * through the one reader (`readLiveness`, `now` defaulting to the clock). Null when the log is in
 * neither folder, or the id or key is not safe. An unreadable log comes back flagged `unreadable`,
 * as `readSessionLog` gives it. Never writes.
 */
export default async function readLog({
	projectKey,
	logId,
	now = Date.now(),
}: {
	projectKey: string;
	logId: string;
	now?: number;
}): Promise<SessionLog | null> {
	let candidates: string[];
	try {
		candidates = [
			resolveSessionLog({ projectKey, sessionId: logId }),
			resolveArchivedLog({ projectKey, sessionId: logId }),
		];
	} catch {
		return null;
	}

	for (const path of candidates) {
		const log = await readSessionLog({ path, sessionId: logId });
		if (log === null) continue;
		const report = await readLiveness({ projectKey, sessions: [{ sessionId: logId, events: log.events }], now });
		return { ...log, liveness: report.sessions[logId]! };
	}
	return null;
}
