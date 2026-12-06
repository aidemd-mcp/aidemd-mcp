import { stat } from "node:fs/promises";
import readIndex from "@/service/session/records/shared/statusIndex/readIndex/index.js";
import updateEntry from "@/service/session/records/shared/statusIndex/updateEntry/index.js";
import scanNewestStatus from "@/service/session/records/shared/readStatus/scanNewestStatus/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import type { StatusRead } from "@/service/session/records/types/index.js";

/**
 * One log's status by the one liveness rule (brief commitments 23, 35): `missing` when neither
 * `events/` nor `archive/` holds the log; otherwise the index entry when its size stamp equals the
 * log's current size; otherwise the newest status line found by scanning the log backwards, with the
 * entry refreshed (best effort, never a reason to fail). Newest `closed` means closed; `started`,
 * `reopened`, no status line or an unreadable log means open. A missing, garbage or lost index only
 * costs one log read. Never throws. Zod-free, because the hook calls it.
 */
export default async function readStatus({
	projectKey,
	logId,
}: {
	projectKey: string;
	logId: string;
}): Promise<StatusRead> {
	const located = await locate({ projectKey, logId });
	if (located === null) return { state: "missing", size: 0 };

	const index = await readIndex({ projectKey });
	const entry = index?.logs[logId];
	if (entry !== undefined && entry.size === located.size) {
		return entry.closedHow === undefined
			? { state: entry.status, size: entry.size }
			: { state: entry.status, closedHow: entry.closedHow, size: entry.size };
	}

	const scanned = await scanNewestStatus({ path: located.path });
	await updateEntry({
		projectKey,
		logId,
		entry:
			scanned.state === "closed" && scanned.closedHow !== undefined
				? { status: "closed", closedHow: scanned.closedHow, size: scanned.size }
				: { status: "open", size: scanned.size },
	});
	return scanned;
}

/** The log's file and size, from `events/` then `archive/`, or null when it is in neither or the id or key is unsafe. */
async function locate({
	projectKey,
	logId,
}: {
	projectKey: string;
	logId: string;
}): Promise<{ path: string; size: number } | null> {
	let candidates: string[];
	try {
		candidates = [
			resolveSessionLog({ projectKey, sessionId: logId }),
			resolveArchivedLog({ projectKey, sessionId: logId }),
		];
	} catch {
		return null;
	}
	for (const file of candidates) {
		try {
			const info = await stat(file);
			if (info.isFile()) return { path: file, size: info.size };
		} catch {
			// not in this folder; try the next
		}
	}
	return null;
}
