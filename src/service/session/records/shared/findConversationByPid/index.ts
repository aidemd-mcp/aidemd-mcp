import readPresence from "@/service/session/records/shared/readPresence/index.js";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";

/**
 * Finds the conversation a Claude process runs, from the hooks' presence: the
 * presence whose `claudePid` is the earliest of `pids` (the nearest ancestor
 * first, because the process table's chain continues to outer Claude processes
 * and the nearest match is the conversation's own, brief commitment 47), the
 * newest `at` among presences sharing that pid, skipping the Claude id named by
 * `exclude`. Returns the Claude id and the log id it names (`sessionId ??
 * claudeSessionId`, commitment 29), or null when no presence matches or the
 * presence folder cannot be read. Never throws. Zod-free, because the hook's
 * `/clear` join calls it.
 */
export default async function findConversationByPid({
	projectKey,
	pids,
	exclude,
}: {
	projectKey: string;
	pids: number[];
	exclude?: string;
}): Promise<{ claudeSessionId: string; logId: string } | null> {
	let presences: Presence[];
	try {
		presences = await readPresence({ projectKey });
	} catch {
		return null;
	}

	let best: { presence: Presence; rank: number; at: number } | null = null;
	for (const presence of presences) {
		if (presence.claudeSessionId === exclude || presence.claudePid === undefined) continue;
		const rank = pids.indexOf(presence.claudePid);
		if (rank === -1) continue;
		const at = Date.parse(presence.at);
		if (best === null || rank < best.rank || (rank === best.rank && at > best.at)) best = { presence, rank, at };
	}

	if (best === null) return null;
	const { claudeSessionId, sessionId } = best.presence;
	return { claudeSessionId, logId: sessionId ?? claudeSessionId };
}
