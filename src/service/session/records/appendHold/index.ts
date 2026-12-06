import resolveConversation from "@/service/session/records/record/session/resolveConversation/index.js";
import store from "@/service/session/records/record/store/index.js";
import type { HoldKind, SessionRef } from "@/service/session/types/index.js";

/**
 * Appends one hold line, `halted` or `halt_cleared`, to this session's own log through `store`, so
 * it is stamped like any report and posted to a running page (brief commitment 16). Only the server
 * writes holds: the agent's intake refuses both kinds. A hold names at least one holder, so an empty
 * list writes nothing. It never throws; `written` says whether the line landed.
 */
export default async function appendHold({
	projectRoot,
	kind,
	holders,
}: {
	projectRoot: string;
	kind: HoldKind;
	holders: SessionRef[];
}): Promise<{ written: boolean }> {
	const [first, ...rest] = holders;
	if (first === undefined) return { written: false };

	await resolveConversation();
	const stored = await store({ projectRoot, event: { kind, holders: [first, ...rest] } });
	return { written: stored.written };
}
