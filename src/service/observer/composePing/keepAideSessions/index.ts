import type { SessionEvents } from "@/service/telemetry/types/index.js";

/** The guard's own records (status, hold, clear and compaction lines): written by hooks and other sessions, never by the agent's work. */
const GUARD_KINDS: ReadonlySet<string> = new Set([
	"started",
	"closed",
	"reopened",
	"halted",
	"halt_cleared",
	"cleared",
	"compacted",
]);

/**
 * Keeps the sessions that ran /aide and measures them from their own reports.
 * A session counts only when its events include an `orchestration_began`, the
 * record only `aide_orchestration_begin` writes; a plain conversation (a log
 * holding only the hook's `started`) and a pre-release log (whose retired
 * `session_started` line is no event) are dropped. From each kept session the
 * guard's status, hold, clear and compaction records are removed, because their
 * times say nothing about AIDE work. A session left with no events is dropped.
 * Pure: no clock, no disk.
 */
export default function keepAideSessions({ sessions }: { sessions: SessionEvents[] }): SessionEvents[] {
	const kept: SessionEvents[] = [];
	for (const session of sessions) {
		// 1. Only a conversation that ran /aide is an AIDE session.
		if (!session.events.some((event) => event.kind === "orchestration_began")) continue;

		// 2. Measure it from the agent's reports alone.
		const events = session.events.filter((event) => !GUARD_KINDS.has(event.kind));
		if (events.length === 0) continue;
		kept.push({ sessionId: session.sessionId, events });
	}
	return kept;
}
