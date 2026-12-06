import type { ConversationBinding } from "@/service/session/records/types/index.js";
import state from "@/service/session/records/record/session/state/index.js";

/**
 * Registers the server's identity inputs once, for `resolveConversation` to use
 * at the first session-tool call (brief commitment 47). Synchronous and
 * read-free: it stores `projectRoot`, the not-yet-settled ancestor pids and the
 * environment's Claude id, and nothing else. A second call is ignored, as is a
 * call after the session was resolved.
 */
export default function bindConversation(binding: ConversationBinding): void {
	if (state.binding !== undefined || state.resolving !== undefined) return;
	state.binding = binding;
}
