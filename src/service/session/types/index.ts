import type { SessionLiveness } from "@/types/index.js";

/**
 * Names one session to the guard. `sessionId` is a log id (the log file's
 * stem); `claudeSessionId` names a conversation that has presence and no log.
 */
export type SessionRef = { sessionId: string } | { claudeSessionId: string };

/** The three kinds of status line a session's log can carry. */
export type StatusKind = "started" | "closed" | "reopened";

/** What opened a session's log: the hook (session start) or the server (first tool call). */
export type StartedBy = "hook" | "server";

/**
 * How a session came to be closed: its own end hook, or another session
 * taking the project over. There is no automatic close for a vanished process.
 */
export type ClosedHow = "end_hook" | "other_session";

/** What brought a closed session back: a prompt, a tool call, a report, or a session start. */
export type ReopenedBy = "prompt" | "tool_call" | "report" | "session_start";

/** The two kinds of hold line: a session was halted, or its halt was cleared. */
export type HoldKind = "halted" | "halt_cleared";

/**
 * A session that holds the project, as the check reports it: the ref it was
 * found by, its log id when it has one, every conversation id it spans, and
 * how alive it looks.
 */
export type Holder = {
	ref: SessionRef;
	logId: string | null;
	claudeSessionIds: string[];
	liveness: SessionLiveness;
};

/** The calling conversation as the server knows it. */
export type CallerRef = {
	logId: string;
	claudeSessionId: string | null;
};

/**
 * The guard check's answer: `clean` (the caller may proceed), `halt` (other
 * sessions hold the project, listed in `holders`) or `error` (the check could
 * not decide, with the cause).
 */
export type CheckVerdict =
	| { verdict: "clean" }
	| { verdict: "halt"; holders: Holder[] }
	| { verdict: "error"; cause: string };
