import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";

/**
 * Opens or continues one conversation's log for the SessionStart hook (source `startup` or
 * `resume`; brief commitment 34). The log id is the one `resolveLogId` names, so the server finds
 * the same log with no coordination. A missing log is created with one `started { by: "hook" }`
 * line (`created`; `continued` when another writer made it first). An archived log is restored
 * first. A log reading closed gets `reopened { by: "session_start" }` appended (`reopened`); an
 * open one is left alone (`continued`). `failed` when the log could not be created, restored or
 * appended to. Never throws. Zod-free, because the hook calls it.
 */
export default async function openConversation({
	projectKey,
	claudeSessionId,
}: {
	projectKey: string;
	claudeSessionId: string;
}): Promise<{ logId: string; outcome: "created" | "continued" | "reopened" | "failed" }> {
	const logId = await resolveLogId({ projectKey, claudeSessionId });
	try {
		const located = await locateLog({ projectKey, logId, restore: true });
		if (located === "archived") return { logId, outcome: "failed" };

		if (located === "missing") {
			const line = build({
				logId,
				pid: process.pid,
				now: Date.now(),
				fields: { kind: "started", by: "hook", claudeSessionId },
			});
			const created = await createLog({ projectKey, logId, line });
			return { logId, outcome: created === "created" ? "created" : created === "exists" ? "continued" : "failed" };
		}

		const status = await readStatus({ projectKey, logId });
		if (status.state !== "closed") return { logId, outcome: "continued" };
		const line = build({
			logId,
			pid: process.pid,
			now: Date.now(),
			fields: { kind: "reopened", by: "session_start" },
		});
		return { logId, outcome: (await appendStatus({ projectKey, logId, line })) ? "reopened" : "failed" };
	} catch {
		return { logId, outcome: "failed" };
	}
}
