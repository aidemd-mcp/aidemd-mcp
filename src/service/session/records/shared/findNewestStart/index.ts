import type { ObserverEvent, OrchestrationBeganEvent } from "@/service/session/records/shared/schema/index.js";

/**
 * The one rule for "what the newest session reported" (brief commitments 12, 38, 46): across the
 * given sessions, the `orchestration_began` event with the greatest `ts`. It returns that recorded
 * event itself, so a field it never carried stays absent and an older session never fills the gap.
 * No `orchestration_began` anywhere gives null (an old log's `session_started` line is no event
 * any more, so it counts for nothing). Read (project root) and the observer (board location)
 * both use it. Pure.
 */
export default function findNewestStart({
	sessions,
}: {
	sessions: { events: ObserverEvent[] }[];
}): OrchestrationBeganEvent | null {
	let newest: OrchestrationBeganEvent | null = null;
	for (const session of sessions) {
		for (const event of session.events) {
			if (event.kind !== "orchestration_began") continue;
			if (newest === null || event.ts > newest.ts) newest = event;
		}
	}
	return newest;
}
