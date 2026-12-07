import type { SessionEvents } from "@/service/telemetry/types/index.js";

/**
 * Keeps the sessions that ran /aide, whole. A session counts only when its
 * events include an `orchestration_began`, the record only
 * `aide_orchestration_begin` writes; a plain conversation (a log holding only
 * the hook's `started`) and a pre-release log (whose retired `session_started`
 * line is no event) are dropped. A kept session keeps every event, the guard's
 * `started`, `closed`, `reopened`, `cleared`, `compacted`, `halted` and
 * `halt_cleared` lines included, plus its `project`: a session's length runs
 * from its first to its last recorded event, because it measures how long the
 * session was open, not working time. Guard lines still never count as a
 * phase, a tool call or a session on their own: countUsage counts phases only
 * from `phase_started`, QA only from `qa_verdict` and tool calls only from the
 * tally, and only sessions that began orchestration reach it. Pure: no clock,
 * no disk.
 */
export default function keepAideSessions({ sessions }: { sessions: SessionEvents[] }): SessionEvents[] {
	return sessions.filter((session) => session.events.some((event) => event.kind === "orchestration_began"));
}
