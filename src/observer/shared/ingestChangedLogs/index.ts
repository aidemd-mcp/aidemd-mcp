import { stat } from "node:fs/promises";
import listSessionIds from "@/service/session/records/shared/listSessionIds/index.js";
import readLog from "@/service/session/records/readLog/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import type { EventStore, ObserverContext } from "../../types/index.js";

/** The size of each log the observer last read, per store, keyed by project key and log id. */
const readSizes = new WeakMap<EventStore, Map<string, number>>();

async function statSize(path: string): Promise<number | null> {
	try {
		return (await stat(path)).size;
	} catch {
		return null;
	}
}

/**
 * Brings every log of a project that changed since the observer last read it into the event store,
 * whichever conversation wrote it: a line appended into another conversation's log (another
 * session's closing, a hookless host's server-written start or reopening) is posted by no one and
 * pinged for by no one, so a ping for the project is where the observer learns it. Costs one size
 * check per log; only a log whose size differs from the one last read is read, and the store's
 * `(sessionId, seq)` dedupe keeps every line once. The size is taken before the read, so a line
 * appended meanwhile is read next time. Returns how many events were newly added. Never throws.
 */
export default async function ingestChangedLogs({
	ctx,
	projectKey,
}: {
	ctx: ObserverContext;
	projectKey: string;
}): Promise<number> {
	try {
		let sizes = readSizes.get(ctx.store);
		if (sizes === undefined) {
			sizes = new Map();
			readSizes.set(ctx.store, sizes);
		}
		let added = 0;
		for (const logId of await listSessionIds({ projectKey })) {
			const size =
				(await statSize(resolveSessionLog({ projectKey, sessionId: logId }))) ??
				(await statSize(resolveArchivedLog({ projectKey, sessionId: logId })));
			if (size === null) continue;
			const key = `${projectKey}/${logId}`;
			if (sizes.get(key) === size) continue;
			sizes.set(key, size);
			const log = await readLog({ projectKey, logId });
			if (log === null || log.unreadable) continue;
			for (const event of log.events) {
				if (ctx.store.accept({ event, projectKey }) === "added") added += 1;
			}
		}
		return added;
	} catch {
		return 0;
	}
}
