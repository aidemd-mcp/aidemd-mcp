import { readdir } from "node:fs/promises";
import { dirname } from "node:path";
import groupConversations from "@/service/session/records/shared/groupConversations/index.js";
import judgeConversation from "@/service/session/records/shared/judgeConversation/index.js";
import pickNewestPresence from "@/service/session/records/shared/judgeConversation/pickNewestPresence/index.js";
import readPresence from "@/service/session/records/shared/readPresence/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import readLog from "@/service/session/records/readLog/index.js";
import isProjectKey from "@/util/runtimePaths/isProjectKey/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import isSessionId from "@/util/runtimePaths/shared/isSessionId/index.js";
import { LOG_EXTENSION } from "@/util/runtimePaths/shared/runtimeNames/index.js";
import type { Result } from "@/types/index.js";
import type { Conversation, ConversationStatus } from "@/service/session/records/types/index.js";
import type { CallerRef } from "@/service/session/types/index.js";

/**
 * Lists one project's conversations with the state the one-open-session check needs (brief
 * commitments 6, 7, 23, 26): presence is grouped into conversations (a `/clear` or resume is one
 * conversation across its Claude ids and logs), and a live log no presence links to is a
 * conversation of its own. Each conversation's state is the newest status line of its current log
 * (`readStatus`: one index read and one stat when the index is fresh); a conversation with no log
 * yet, or a log with no status line, is open. Only open conversations other than the caller's own
 * are judged for liveness, by reading that one log: the caller can never hold, and its own log is
 * the one that grows all session, so its liveness is left null and the cost per report stays low.
 * An unreadable presence folder counts as no
 * presence, like every other reader. Never writes.
 *
 * Error codes:
 * - `RECORDS_UNREADABLE`: the project's events folder exists but cannot be listed. The message names
 *   the folder's role and the error code, never any contents.
 */
export default async function listConversations({
	projectKey,
	now,
	caller,
}: {
	projectKey: string;
	now: number;
	/** The calling conversation; when given, its own conversation is listed without a liveness. */
	caller?: CallerRef;
}): Promise<Result<ConversationStatus[], "RECORDS_UNREADABLE">> {
	if (!isProjectKey(projectKey)) return { data: [] };

	// 1. The live logs; no events folder means no logs.
	const listed = await listLogIds({ projectKey });
	if ("error" in listed) return listed;

	// 2. Presence grouped into conversations, plus one conversation per log no presence links to.
	const presences = await readPresence({ projectKey }).catch(() => []);
	const grouped = groupConversations({ presences });
	const linked = new Set(grouped.flatMap(({ sessionIds }) => sessionIds));
	const loose = listed.data
		.filter((logId) => !linked.has(logId))
		.map((logId): Conversation => ({ sessionIds: [logId], claudeSessionIds: [], presences: [] }));
	const conversations = [...grouped, ...loose].sort((a, b) => a.sessionIds[0].localeCompare(b.sessionIds[0]));

	// 3. State of each conversation, in parallel.
	return { data: await Promise.all(conversations.map((conversation) => describe({ projectKey, conversation, now, caller }))) };
}

/** The ids of the live logs, or the error when the events folder cannot be listed. */
async function listLogIds({
	projectKey,
}: {
	projectKey: string;
}): Promise<{ data: string[] } | { error: { code: "RECORDS_UNREADABLE"; message: string; cause: unknown } }> {
	const folder = dirname(resolveSessionLog({ projectKey, sessionId: "probe" }));
	try {
		const entries = await readdir(folder, { withFileTypes: true });
		return {
			data: entries
				.filter((entry) => entry.isFile() && entry.name.endsWith(LOG_EXTENSION))
				.map((entry) => entry.name.slice(0, -LOG_EXTENSION.length))
				.filter(isSessionId),
		};
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "ENOENT") return { data: [] };
		return {
			error: { code: "RECORDS_UNREADABLE", message: `The events folder could not be read (${code ?? "unknown error"})`, cause: error },
		};
	}
}

/** One conversation's status: its current log's state, and its liveness when it is open. */
async function describe({
	projectKey,
	conversation,
	now,
	caller,
}: {
	projectKey: string;
	conversation: Conversation;
	now: number;
	caller: CallerRef | undefined;
}): Promise<ConversationStatus> {
	const newest = pickNewestPresence({ presences: conversation.presences });
	const currentLogId = newest === null ? (conversation.sessionIds[0] ?? null) : (newest.sessionId ?? newest.claudeSessionId);
	const base = { logIds: conversation.sessionIds, currentLogId, claudeSessionIds: conversation.claudeSessionIds };
	const status = currentLogId === null ? null : await readStatus({ projectKey, logId: currentLogId });

	if (status?.state === "closed") {
		return { ...base, state: "closed", ...(status.closedHow === undefined ? {} : { closedHow: status.closedHow }), liveness: null };
	}

	// The caller's own conversation never holds, so it needs no liveness, and its log is the big one.
	if (caller !== undefined && isCallers({ conversation, caller })) return { ...base, state: "open", liveness: null };

	// Open: a log that is there is read and judged; a presence-only conversation is judged with no events.
	const log = currentLogId === null ? null : await readLog({ projectKey, logId: currentLogId, now });
	const liveness = log?.liveness ?? (await judgeConversation({ conversation, events: [], now }));
	return { ...base, state: "open", liveness };
}

/** Whether a conversation is the caller's own: it spans the caller's log id or Claude id. */
function isCallers({ conversation, caller }: { conversation: Conversation; caller: CallerRef }): boolean {
	if (conversation.sessionIds.includes(caller.logId)) return true;
	return caller.claudeSessionId !== null && conversation.claudeSessionIds.includes(caller.claudeSessionId);
}
