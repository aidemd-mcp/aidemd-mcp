import resolveConversation from "@/service/session/records/record/session/resolveConversation/index.js";
import type { CallerRef } from "@/service/session/types/index.js";

/**
 * The calling conversation as the guard sees it: the log id and Claude id of the session the server
 * bound to its conversation at the first call. Never rejects, because `resolveConversation` never does.
 */
export default async function callerOf(): Promise<CallerRef> {
	const session = await resolveConversation();
	return { logId: session.sessionId, claudeSessionId: session.claudeSessionId };
}
