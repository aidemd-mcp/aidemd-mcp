import type { SessionRef } from "@/service/session/types/index.js";

/**
 * Names a session ref for a history label: `session <first 8 chars>` for a log
 * id, `conversation <first 8 chars>` for a conversation id. The id is shortened
 * only here; callers keep the full id for the row's detail.
 */
export default function describeRef({ ref }: { ref: SessionRef }): string {
	if ("sessionId" in ref) return `session ${ref.sessionId.slice(0, 8)}`;
	return `conversation ${ref.claudeSessionId.slice(0, 8)}`;
}
