import { movedInputSchema } from "@/service/session/records/shared/schema/index.js";
import type { MoveOutcome } from "@/service/session/records/types/index.js";
import resolveConversation from "@/service/session/records/record/session/resolveConversation/index.js";
import hasBegun from "../shared/hasBegun/index.js";
import store from "@/service/session/records/record/store/index.js";

/**
 * Record a finished folder move as a `folder_moved` event. Only the move
 * operation calls it: an agent's report of the kind is refused by `record`.
 * Nothing is written unless the session's log holds an `orchestration_began`
 * (`not-started`; read once, then cached on the process session, so a resumed process
 * records moves without a second begin; brief commitment 41), a bad path is
 * `invalid`, and a closed session does not stop it: there is no agent reply to
 * flag. It never throws.
 */
export default async function move({
	projectRoot,
	from,
	to,
}: {
	projectRoot: string;
	from: string;
	to: string;
}): Promise<MoveOutcome> {
	// 1. Only a session that ran /aide records.
	const session = await resolveConversation();
	if (!(await hasBegun({ projectRoot, session }))) {
		return { logged: "not-started", delivered: false };
	}
	session.beganRecorded = true;

	// 2. Validate the folders.
	const parsed = movedInputSchema.safeParse({ kind: "folder_moved", from, to });
	if (!parsed.success) return { logged: "invalid", delivered: false };

	// 3. Stamp, append, post.
	const stored = await store({ projectRoot, event: parsed.data });
	return { logged: stored.written ? "written" : "write-failed", delivered: stored.delivered };
}
