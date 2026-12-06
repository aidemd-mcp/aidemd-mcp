import type { CallerRef, Holder, SessionRef } from "@/service/session/types/index.js";
import type { ConversationStatus } from "@/service/session/records/types/index.js";

/** The text a ref sorts by, so equal activity times order the same way every time. */
function refText(ref: SessionRef): string {
	return "sessionId" in ref ? `s:${ref.sessionId}` : `c:${ref.claudeSessionId}`;
}

/** Whether a conversation is the caller's own: it spans the caller's log id or Claude id, however many processes it covers. */
function isCallers(conversation: ConversationStatus, caller: CallerRef): boolean {
	if (conversation.logIds.includes(caller.logId)) return true;
	return caller.claudeSessionId !== null && conversation.claudeSessionIds.includes(caller.claudeSessionId);
}

/** Turns one open conversation into a holder, named by its current log when it has one, else by its first Claude id. */
function toHolder(conversation: ConversationStatus): Holder {
	if (conversation.liveness === null) {
		throw new Error(
			`open conversation ${conversation.currentLogId ?? conversation.claudeSessionIds[0]} has no liveness; records judges every open one`,
		);
	}
	const ref: SessionRef =
		conversation.currentLogId !== null
			? { sessionId: conversation.currentLogId }
			: { claudeSessionId: conversation.claudeSessionIds[0] };
	return {
		ref,
		logId: conversation.currentLogId,
		claudeSessionIds: conversation.claudeSessionIds,
		liveness: conversation.liveness,
	};
}

/**
 * The open conversations of the project other than the caller's own, as holders.
 * Closed conversations never hold. Newest activity first, conversations with no
 * activity time last, ties by ref text.
 */
export default function findHolders({
	conversations,
	caller,
}: {
	conversations: ConversationStatus[];
	caller: CallerRef;
}): Holder[] {
	return conversations
		.filter((conversation) => conversation.state === "open" && !isCallers(conversation, caller))
		.map(toHolder)
		.sort((x, y) => {
			const xAt = x.liveness.lastActivityAt;
			const yAt = y.liveness.lastActivityAt;
			if (xAt !== yAt) {
				if (xAt === null) return 1;
				if (yAt === null) return -1;
				return xAt < yAt ? 1 : -1;
			}
			const xText = refText(x.ref);
			const yText = refText(y.ref);
			return xText < yText ? -1 : xText > yText ? 1 : 0;
		});
}
