import type { ObserverEvent } from "@/types/index.js";
import format from "@/util/utcDate/format/index.js";

import type { SessionEvents } from "../../types/index.js";

/**
 * The sessions that belong to `day`: entries sharing a `sessionId` are merged
 * into one (one copy per `seq`), each session's events are ordered by `seq`,
 * and a session is kept when its first event's UTC date is `day`, so a session
 * is counted once, on the day it started (brief commitment 11). The merged
 * session's `project` is the project of the entry that supplied its first
 * event; on a tie of `seq` the entry handed first wins.
 */
export default function attributeSessions({
	day,
	sessions,
}: {
	day: string;
	sessions: SessionEvents[];
}): SessionEvents[] {
	const bySession = new Map<string, { project: number; firstSeq: number; bySeq: Map<number, ObserverEvent> }>();
	for (const { sessionId, project, events } of sessions) {
		const merged = bySession.get(sessionId) ?? { project, firstSeq: Infinity, bySeq: new Map<number, ObserverEvent>() };
		for (const event of events) {
			if (!merged.bySeq.has(event.seq)) merged.bySeq.set(event.seq, event);
			if (event.seq < merged.firstSeq) {
				merged.firstSeq = event.seq;
				merged.project = project;
			}
		}
		bySession.set(sessionId, merged);
	}

	const attributed: SessionEvents[] = [];
	for (const [sessionId, { project, bySeq }] of bySession) {
		const events = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
		if (events.length === 0) continue;
		if (format({ at: new Date(events[0].ts) }) !== day) continue;
		attributed.push({ sessionId, project, events });
	}
	return attributed;
}
