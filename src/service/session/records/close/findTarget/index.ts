import locateLog from "@/service/session/records/shared/locateLog/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";

/**
 * What a close names (brief commitments 10 and 40): a live or archived log id, else a Claude id
 * with presence (its log is `resolveLogId`, which may not exist yet). `claudeSessionId` is the
 * presence's own Claude id when the id was one, else null. Null when the id names neither a log
 * nor a presence of the project. Never throws.
 */
export default async function findTarget({
	projectKey,
	id,
	presences,
}: {
	projectKey: string;
	id: string;
	presences: Presence[];
}): Promise<{ logId: string; claudeSessionId: string | null } | null> {
	if ((await locateLog({ projectKey, logId: id })) !== "missing") return { logId: id, claudeSessionId: null };
	if (!presences.some((presence) => presence.claudeSessionId === id)) return null;
	return { logId: await resolveLogId({ projectKey, claudeSessionId: id }), claudeSessionId: id };
}
