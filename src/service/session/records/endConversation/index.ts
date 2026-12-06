import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";

/**
 * Closes one conversation's log for the SessionEnd hook with `closed { how: "end_hook" }`.
 * `no-log` when the conversation has no log (nothing is written, so the session reads open and the
 * check errs toward a halt); `already-closed` when the log reads closed already or is archived
 * (only a closed log is archived), so a repeat writes nothing; `failed` when the line could not be
 * appended. Never throws. Zod-free, because the hook calls it.
 */
export default async function endConversation({
	projectKey,
	claudeSessionId,
}: {
	projectKey: string;
	claudeSessionId: string;
}): Promise<{ outcome: "closed" | "already-closed" | "no-log" | "failed" }> {
	try {
		const logId = await resolveLogId({ projectKey, claudeSessionId });
		const located = await locateLog({ projectKey, logId });
		if (located === "missing") return { outcome: "no-log" };
		if (located === "archived") return { outcome: "already-closed" };

		const status = await readStatus({ projectKey, logId });
		if (status.state === "closed") return { outcome: "already-closed" };
		const line = build({
			logId,
			pid: process.pid,
			now: Date.now(),
			fields: { kind: "closed", how: "end_hook" },
		});
		return { outcome: (await appendStatus({ projectKey, logId, line })) ? "closed" : "failed" };
	} catch {
		return { outcome: "failed" };
	}
}
