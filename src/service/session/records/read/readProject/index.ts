import { readdir } from "node:fs/promises";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import { LOG_EXTENSION } from "@/util/runtimePaths/shared/runtimeNames/index.js";
import findNewestStart from "@/service/session/records/shared/findNewestStart/index.js";
import attachLiveness from "@/service/session/records/shared/attachLiveness/index.js";
import readSessionLog from "@/service/session/records/shared/readSessionLog/index.js";
import type { ProjectLog, RawSessionLog } from "@/service/session/records/types/index.js";

/**
 * Reads one project folder's recorded sessions, oldest first by their first
 * event's `ts` (the file stem breaks a tie, for log stems are no longer always
 * timestamps), and the root its newest session reported, each session with its liveness and the
 * project's unlinked presence (one `readLiveness` call per project). Resolves
 * null when the folder has no events folder or session left in it, so the
 * project listing never shows an empty project. `projectRoot` is exactly what the newest
 * `orchestration_began` carried, never inferred (brief commitments 38, 46). It never
 * writes.
 */
export default async function readProject({
	projectKey,
	eventsFolder,
}: {
	projectKey: string;
	eventsFolder: string;
}): Promise<ProjectLog | null> {
	// 1. List the events folder; no folder means this project holds no session.
	let entries;
	try {
		entries = await readdir(eventsFolder, { withFileTypes: true });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}

	// 2. Keep regular session-log files; the stem is the session id.
	const stems = entries
		.filter((entry) => entry.isFile() && entry.name.endsWith(LOG_EXTENSION))
		.map((entry) => entry.name.slice(0, -LOG_EXTENSION.length));

	// 3. Resolve each stem's path; a stem that is not a safe session id is not a session file.
	const files: { sessionId: string; path: string }[] = [];
	for (const sessionId of stems) {
		try {
			files.push({ sessionId, path: resolveSessionLog({ projectKey, sessionId }) });
		} catch {
			continue;
		}
	}

	// 4. Read every session in parallel and drop any that vanished.
	const logs = await Promise.all(files.map(({ sessionId, path }) => readSessionLog({ path, sessionId })));
	const read = logs.filter((log): log is RawSessionLog => log !== null);
	if (read.length === 0) return null;

	// 5. Order by the first event's ts, the stem as tie-break; a log with no event sorts last.
	const raw = [...read].sort((a, b) => {
		const aTs = a.events[0]?.ts ?? "\uffff";
		const bTs = b.events[0]?.ts ?? "\uffff";
		if (aTs !== bTs) return aTs < bTs ? -1 : 1;
		return a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0;
	});

	// 6. Judge every session and the unlinked presence in one liveness read.
	const { sessions, unlinked } = await attachLiveness({ projectKey, logs: raw });

	// 7. The root is what the newest session reported, or null when none did.
	return { projectKey, projectRoot: findNewestStart({ sessions })?.projectRoot ?? null, sessions, unlinked };
}
