import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import findConversationByPid from "@/service/session/records/shared/findConversationByPid/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import linkPresence from "@/service/session/records/linkPresence/index.js";

/**
 * Joins a `/clear`'s new Claude id to the conversation its Claude process ran before (brief
 * commitment 33), for the SessionStart hook with source `clear`, called after the hook's own
 * presence touch wrote the new id's presence with `claudePid`. The conversation is found by the
 * process id alone, with no time window: the presence of another id (not `claudeSessionId`) with the
 * same `claudePid` names it and its log. `no-source` when the hook had no pid, no such presence
 * exists, or its log is gone; the hook then opens the new id's own log. `already-joined` when the
 * new id's presence already links that log, so a repeat writes nothing and `cleared` is recorded
 * once. Otherwise the presence is linked to the log and one `cleared { from, to }` line is appended
 * (an archived log is restored first): `joined`. It never closes the old id, never writes a second
 * log or a `started`, and needs nothing from the old id's SessionEnd. `failed` when the link or the
 * line could not be written. Never throws. Zod-free, because the hook calls it.
 */
export default async function joinClear({
	projectKey,
	claudeSessionId,
	claudePid,
}: {
	projectKey: string;
	claudeSessionId: string;
	claudePid: number | null;
}): Promise<{ outcome: "joined" | "already-joined"; logId: string } | { outcome: "no-source" } | { outcome: "failed" }> {
	if (claudePid === null) return { outcome: "no-source" };
	try {
		const source = await findConversationByPid({ projectKey, pids: [claudePid], exclude: claudeSessionId });
		if (source === null) return { outcome: "no-source" };
		const { claudeSessionId: fromClaudeSessionId, logId } = source;

		if ((await resolveLogId({ projectKey, claudeSessionId })) === logId) return { outcome: "already-joined", logId };

		const located = await locateLog({ projectKey, logId, restore: true });
		if (located === "missing") return { outcome: "no-source" };
		if (located === "archived") return { outcome: "failed" };

		if (!(await linkPresence({ projectKey, claudeSessionId, logId }))) return { outcome: "failed" };
		const line = build({
			logId,
			pid: process.pid,
			now: Date.now(),
			fields: { kind: "cleared", fromClaudeSessionId, toClaudeSessionId: claudeSessionId },
		});
		return (await appendStatus({ projectKey, logId, line })) ? { outcome: "joined", logId } : { outcome: "failed" };
	} catch {
		return { outcome: "failed" };
	}
}
