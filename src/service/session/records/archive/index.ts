import { mkdir, rename } from "node:fs/promises";
import { dirname } from "node:path";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import readLiveness from "@/service/session/records/readLiveness/index.js";
import readSessionLog from "@/service/session/records/shared/readSessionLog/index.js";
import updateEntry from "@/service/session/records/shared/statusIndex/updateEntry/index.js";
import type { ArchiveOutcome } from "@/service/session/records/types/index.js";

/**
 * Archives one past session: moves its event log from the project's `events` folder into the
 * project's `archive` folder, creating it when needed. Nothing else is touched. Refuses while the
 * session is live, judged by the rule the page shows, and refuses a log that cannot be read (its
 * liveness cannot be judged, and moving on that guess could hide a live session). Only a session
 * whose newest status line is `closed` may move; one reading open is refused, however quiet. After
 * the move the session's entry leaves the project status index (best effort: an index failure never
 * changes the outcome). An unsafe key or id, a missing session, a live one and an unreadable one are
 * returned as values; a failed move other than a vanished file throws.
 */
export default async function archiveSession(input: { projectKey: string; sessionId: string }): Promise<ArchiveOutcome> {
	// 1. Turn key and id into both paths; an unsafe key or id is rejected, never resolved.
	let from: string;
	let to: string;
	try {
		from = resolveSessionLog(input);
		to = resolveArchivedLog(input);
	} catch (error) {
		return { outcome: "invalid-id", detail: (error as Error).message };
	}

	// 2. Read the session the way `read` sees it; no file means nothing to archive.
	const log = await readSessionLog({ path: from, sessionId: input.sessionId });
	if (!log) return { outcome: "not-found" };
	if (log.unreadable) return { outcome: "unreadable" };

	// 3. Only an ended session may move; the one liveness reader decides, as it does for the page.
	const report = await readLiveness({
		projectKey: input.projectKey,
		sessions: [{ sessionId: input.sessionId, events: log.events }],
		now: Date.now(),
	});
	if (report.sessions[input.sessionId]?.state !== "ended") return { outcome: "live" };

	// 4. Move exactly this one file; a file that vanished since the read is not-found.
	await mkdir(dirname(to), { recursive: true });
	try {
		await rename(from, to);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return { outcome: "not-found" };
		throw error;
	}

	// 5. The index describes only logs in events/; a failed index write changes nothing.
	await updateEntry({ projectKey: input.projectKey, logId: input.sessionId, entry: null });

	return { outcome: "archived" };
}
