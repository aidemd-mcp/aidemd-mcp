import type { SessionRef } from "@/service/session/types/index.js";

/** A held session's holder as a short id: the first 8 characters of its log or conversation id. */
export default function shortRef({ ref }: { ref: SessionRef }): string {
	return ("sessionId" in ref ? ref.sessionId : ref.claudeSessionId).slice(0, 8);
}
