import type { SessionLiveness } from "@/types/index.js";
import type { HeldSession, SessionListing } from "../../types/index.js";

/**
 * Turns the held sessions into the rows of the sessions list. Each row's liveness is copied from
 * `liveness` (the recording side's judgement, read by `readHeldLiveness`); nothing is judged here, so
 * every listing agrees with the archive refusal. The start details (project root, kanban tag) come
 * from the session's first `orchestration_began` event; the brain folder is never reported. A session with no entry in `liveness` throws:
 * the caller asked for every session it passes.
 */
export default function summarizeSessions({
	sessions,
	liveness,
}: {
	sessions: HeldSession[];
	liveness: Record<string, SessionLiveness>;
}): SessionListing[] {
	return sessions.map(({ sessionId, events }) => {
		const judged = liveness[sessionId];
		if (judged === undefined) throw new Error(`No liveness was read for session ${sessionId}.`);
		const started = events.find((event) => event.kind === "orchestration_began");
		const anchor = started ?? events[0];
		const metadata =
			started === undefined
				? null
				: {
						...(started.projectRoot !== undefined && { projectRoot: started.projectRoot }),
						...(started.kanbanTag !== undefined && { kanbanTag: started.kanbanTag }),
					};
		return {
			sessionId,
			startedAt: anchor?.ts ?? null,
			metadata,
			eventCount: events.length,
			lastEventAt: events.at(-1)?.ts ?? null,
			liveness: judged,
		};
	});
}
