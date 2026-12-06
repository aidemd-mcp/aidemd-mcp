import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import type { ReopenedBy } from "@/service/session/types/index.js";

/**
 * Brings a closed log back with `reopened { by }`: the hook's `prompt` and `tool_call`, and the
 * server's `report` (before it appends the event). An archived log is restored first. A log
 * reading closed gets the line (`reopened`); an open one is left alone (`open`); `no-log` when
 * there is no log; `failed` when the log could not be restored or appended to. Never throws.
 * The server passes its session's `nextSeq`, so the line sorts before the event it is written
 * for (brief commitment 30); a hook passes none and gets a hook-band seq. Zod-free, because the
 * hook calls it.
 */
export default async function reopenConversation({
	projectKey,
	logId,
	by,
	nextSeq,
}: {
	projectKey: string;
	logId: string;
	by: ReopenedBy;
	nextSeq?: () => number;
}): Promise<{ outcome: "reopened" | "open" | "no-log" | "failed" }> {
	try {
		const located = await locateLog({ projectKey, logId, restore: true });
		if (located === "missing") return { outcome: "no-log" };
		if (located === "archived") return { outcome: "failed" };

		const status = await readStatus({ projectKey, logId });
		if (status.state !== "closed") return { outcome: "open" };
		const built = build({ logId, pid: process.pid, now: Date.now(), fields: { kind: "reopened", by } });
		const line = nextSeq === undefined ? built : { ...built, seq: nextSeq() };
		return { outcome: (await appendStatus({ projectKey, logId, line })) ? "reopened" : "failed" };
	} catch {
		return { outcome: "failed" };
	}
}
