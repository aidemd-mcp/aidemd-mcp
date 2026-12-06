import readLog from "@/service/session/records/readLog/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import type { ObserverContext } from "../../types/index.js";

/**
 * Brings one conversation's recorded log into the event store: the log id is resolved the way the
 * hook and the server resolve it (a `/clear`-joined id reads the joined log), and every event of
 * the log goes through `store.accept`, whose `(sessionId, seq)` dedupe keeps each line once. Returns
 * how many events were newly added. A missing or unreadable log adds nothing. Never throws.
 */
export default async function ingestConversation({
	ctx,
	projectKey,
	claudeSessionId,
}: {
	ctx: ObserverContext;
	projectKey: string;
	claudeSessionId: string;
}): Promise<number> {
	try {
		const logId = await resolveLogId({ projectKey, claudeSessionId });
		const log = await readLog({ projectKey, logId });
		if (log === null || log.unreadable) return 0;
		let added = 0;
		for (const event of log.events) {
			if (ctx.store.accept({ event, projectKey }) === "added") added += 1;
		}
		return added;
	} catch {
		return 0;
	}
}
