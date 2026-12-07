import type { SessionLog } from "@/service/session/records/types/index.js";
import type { SessionEvents } from "@/service/telemetry/types/index.js";

/**
 * Reduces every project's live and archived session logs to one entry per
 * `sessionId`: events united by `seq` (one copy each) in `seq` order, plus
 * `project`, the index of the project array whose log supplied the session's
 * lowest-`seq` event (the first one met wins a tie). The number stands for a
 * project and carries nothing about it. Only `sessionId`, `project` and
 * `events` survive, so no root, key, liveness or other log field travels into
 * telemetry (brief commitments 11, 13). A session with no events (an
 * `unreadable` log) is dropped. Pure: no clock, no disk.
 */
export default function dedupeSessions({ projects }: { projects: SessionLog[][] }): SessionEvents[] {
	// 1. Group each log's events by session id, one copy per seq, noting which project holds the first.
	const bySession = new Map<
		string,
		{ events: Map<number, SessionEvents["events"][number]>; project: number; firstSeq: number }
	>();
	projects.forEach((logs, project) => {
		for (const log of logs) {
			const entry = bySession.get(log.sessionId) ?? { events: new Map(), project, firstSeq: Infinity };
			for (const event of log.events) {
				if (!entry.events.has(event.seq)) entry.events.set(event.seq, event);
				if (event.seq < entry.firstSeq) {
					entry.firstSeq = event.seq;
					entry.project = project;
				}
			}
			bySession.set(log.sessionId, entry);
		}
	});

	// 2. Order each session's events by seq and keep only sessions that have any.
	const sessions: SessionEvents[] = [];
	for (const [sessionId, { events, project }] of bySession) {
		if (events.size === 0) continue;
		sessions.push({ sessionId, project, events: [...events.values()].sort((a, b) => a.seq - b.seq) });
	}
	return sessions;
}
