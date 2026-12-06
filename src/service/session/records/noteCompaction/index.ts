import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";

/**
 * Notes a compaction for the SessionStart hook (source `compact`): appends `compacted {}` to the
 * conversation's live log. It is not a status line, so the index is not touched and the status does
 * not change. `no-log` when the conversation has no live log; `failed` when the append failed.
 * Never throws. Zod-free, because the hook calls it.
 */
export default async function noteCompaction({
	projectKey,
	claudeSessionId,
}: {
	projectKey: string;
	claudeSessionId: string;
}): Promise<{ outcome: "noted" | "no-log" | "failed" }> {
	try {
		const logId = await resolveLogId({ projectKey, claudeSessionId });
		if ((await locateLog({ projectKey, logId })) !== "live") return { outcome: "no-log" };

		const line = build({ logId, pid: process.pid, now: Date.now(), fields: { kind: "compacted" } });
		return { outcome: (await appendStatus({ projectKey, logId, line })) ? "noted" : "failed" };
	} catch {
		return { outcome: "failed" };
	}
}
