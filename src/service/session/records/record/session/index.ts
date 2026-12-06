import type { ProcessSession } from "@/service/session/records/types/index.js";
import createSession from "@/service/session/records/record/session/createSession/index.js";
import createSessionId from "@/service/session/records/record/session/createSessionId/index.js";
import state from "@/service/session/records/record/session/state/index.js";

/**
 * Returns the per-process session: the one `resolveConversation` resolved when
 * it has run, else a per-process session created on the first call (a host with
 * no conversation id, as before), the same object on every later call. Callers
 * that need the conversation's log run `resolveConversation` first; `store`
 * stamps with this and is always called after a resolve.
 */
export default function getSession(): ProcessSession {
	state.session ??= createSession({ logId: createSessionId({ now: new Date() }), claudeSessionId: null });
	return state.session;
}
