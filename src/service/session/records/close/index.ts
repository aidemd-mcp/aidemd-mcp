import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import groupConversations from "@/service/session/records/shared/groupConversations/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import readPresence from "@/service/session/records/shared/readPresence/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import findTarget from "@/service/session/records/close/findTarget/index.js";
import type { CloseOutcome } from "@/service/session/records/types/index.js";
import describeError from "@/util/describeError/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import isSessionId from "@/util/runtimePaths/shared/isSessionId/index.js";

/**
 * Closes another session of the caller's own project by appending one `closed { how:
 * "other_session", bySessionId }` line to its log (brief commitments 10, 40); deletes nothing.
 * `id` is a log id (live or archived) or the Claude id of a conversation with presence. The caller's
 * own conversation is refused (`own-session`): the target's conversation contains the caller's log
 * (`byLogId`) or its Claude id (`callerClaudeSessionId`). A log that already reads closed gets
 * nothing (`already-closed`); a Claude id with presence and no log gets a log named by it holding
 * the one `closed` line; an id nothing carries is `unknown`. A bad id is `invalid-id`. The tool
 * cannot see the user's yes: the observer skill asks first. It never throws; a failed read or write
 * is `failed` with the reason.
 */
export default async function close({
	projectRoot,
	id,
	byLogId,
	callerClaudeSessionId,
}: {
	projectRoot: string;
	id: string;
	byLogId: string;
	callerClaudeSessionId: string | null;
}): Promise<CloseOutcome> {
	if (!isSessionId(id)) return { outcome: "invalid-id", id, detail: `Invalid session id "${id}"` };
	if (id === byLogId || id === callerClaudeSessionId) return { outcome: "own-session", id };

	try {
		const { projectKey } = resolve({ projectRoot });

		// 1. What the id names.
		const presences = await readPresence({ projectKey });
		const target = await findTarget({ projectKey, id, presences });
		if (target === null) return { outcome: "unknown", id };

		// 2. The caller's own conversation is never closed from here.
		if (target.logId === byLogId) return { outcome: "own-session", id };
		const conversation = groupConversations({ presences }).find(
			(candidate) =>
				candidate.sessionIds.includes(target.logId) ||
				(target.claudeSessionId !== null && candidate.claudeSessionIds.includes(target.claudeSessionId)),
		);
		if (
			conversation !== undefined &&
			(conversation.sessionIds.includes(byLogId) ||
				(callerClaudeSessionId !== null && conversation.claudeSessionIds.includes(callerClaudeSessionId)))
		) {
			return { outcome: "own-session", id };
		}

		// 3. The closing line, written once.
		const status = await readStatus({ projectKey, logId: target.logId });
		if (status.state === "closed") return { outcome: "already-closed", id };
		const line = build({
			logId: target.logId,
			pid: process.pid,
			now: Date.now(),
			fields: { kind: "closed", how: "other_session", bySessionId: byLogId },
		});
		if (status.state === "missing") {
			const made = await createLog({ projectKey, logId: target.logId, line });
			if (made === "created") return { outcome: "closed", id };
			if (made === "failed") return { outcome: "failed", id, detail: "the session's log could not be created" };
		}

		// 4. An existing log: back into events/ when archived, then the line.
		if ((await locateLog({ projectKey, logId: target.logId, restore: true })) !== "live") {
			return { outcome: "failed", id, detail: "the session's archived log could not be restored" };
		}
		const appended = await appendStatus({ projectKey, logId: target.logId, line });
		return appended ? { outcome: "closed", id } : { outcome: "failed", id, detail: "the closing line could not be appended" };
	} catch (error) {
		return { outcome: "failed", id, detail: describeError({ error }) };
	}
}
