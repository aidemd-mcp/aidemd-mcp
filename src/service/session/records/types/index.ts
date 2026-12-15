import type { ClosedHow, SessionRef } from "@/service/session/types/index.js";
import type {
	HoldLine,
	ObserverEvent,
	OrchestrationBeganEvent,
} from "@/service/session/records/shared/schema/index.js";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";

/** What `record` reports back; it never throws, so every outcome is a value. */
export type RecordOutcome = {
	/**
	 * What happened to the log line. `invalid`: the input failed `inputSchema`,
	 * nothing written or posted. `start-refused`: the input's kind is
	 * `orchestration_began`, which only `begin` records; nothing written or posted.
	 * `move-refused`: the input's kind is `folder_moved`, which only a finished
	 * move records; nothing written or posted.
	 * `allow-refused`: the input's kind is `folder_allowed`, which only a kept allow records;
	 * nothing written or posted.
	 * `write-failed`: the append failed. `written`: the line is on disk.
	 */
	logged: "written" | "write-failed" | "invalid" | "start-refused" | "move-refused" | "allow-refused";
	/** True only when the running observer answered 2xx. */
	delivered: boolean;
	/**
	 * True when this report found its session closed and appended `reopened { by: "report" }`
	 * before the event (brief commitment 7). Always false for an input that was refused.
	 */
	reopened: boolean;
	/** The id of the session this process records, on every outcome. */
	sessionId: string;
	/** The Zod issue summary (`invalid`) or the fs error code or message (`write-failed`). */
	detail?: string;
};

/** What `begin` reports back; it never throws, so every outcome is a value. */
export type BeginOutcome = {
	/**
	 * `recorded`: this call wrote the session's `orchestration_began`. `already-began`: the log
	 * already held one, so nothing was written (the first fields win). `write-failed`: the input
	 * was invalid or the log could not be created or appended to; `detail` says why.
	 */
	outcome: "recorded" | "already-began" | "write-failed";
	/** True when this call created the session's log (a host with no SessionStart hook, or a hook killed before it wrote). */
	created: boolean;
	/** The log id of the session this process records, on every outcome. */
	sessionId: string;
	detail?: string;
};

/** What `close` reports back; every refusal is a value, never a thrown error. */
export type CloseOutcome = {
	/**
	 * `closed`: this call appended the `closed` line. `already-closed`: the log already read closed,
	 * nothing written. `own-session`: the id names the caller's own conversation. `unknown`: no log
	 * and no presence carries the id. `invalid-id`: the id is not a safe session id. `failed`: the
	 * line could not be written; `detail` says why.
	 */
	outcome: "closed" | "already-closed" | "own-session" | "unknown" | "invalid-id" | "failed";
	/** The id the caller asked about, echoed. */
	id: string;
	detail?: string;
};

/** What `move` reports back; it never throws, so every outcome is a value. */
export type MoveOutcome = {
	/** `not-started`: the session's log holds no `orchestration_began`, nothing written or posted. `invalid`: the folders failed `movedInputSchema`. */
	logged: "written" | "write-failed" | "not-started" | "invalid";
	/** True only when the running observer answered 2xx. */
	delivered: boolean;
};

/** What `allow` reports back; it never throws, so every outcome is a value. */
export type AllowOutcome = {
	/** `not-started`: the session's log holds no `orchestration_began`, nothing written or posted. `invalid`: the fields failed `allowedInputSchema`. */
	logged: "written" | "write-failed" | "not-started" | "invalid";
	/** True only when the running observer answered 2xx. */
	delivered: boolean;
};

/** One session's liveness as `judgeLiveness` decides it (brief commitments 23, 25, 76, 96). */
export type SessionLiveness = {
	/** `ended` once the newest status line is a `closed` line; otherwise the presence's `working` or `waiting`, or `working` for a session with no presence. */
	state: "working" | "waiting" | "ended";
	/** The newest of the presence time, the transcript's last write and the newest event time (ISO); null when there is none. */
	lastActivityAt: string | null;
	/** Whole minutes since `lastActivityAt`; 0 when it is null. */
	quietMinutes: number;
	/** True on a session that is not ended when it has been quiet longer than `SESSION_QUIET_LIMIT_MS`. */
	maybeStuck: boolean;
	/** How the newest `closed` line closed the session; present only when `state` is `ended`. */
	closedHow?: ClosedHow;
	/** The holders of the newest hold line when it is `halted` and the session is not ended; else null. */
	heldBy: SessionRef[] | null;
	/** Evidence only: the presence's transcript ends in the session's own closing record. Never changes `state`. */
	transcriptClosed: boolean;
};

/** One conversation as the event module groups it: its observer session ids and its Claude session ids, each ascending (brief commitments #132, #133). */
export type ConversationRef = {
	sessionIds: string[];
	claudeSessionIds: string[];
};

/** A conversation with the presence records that tie it together; event-internal. */
export type Conversation = ConversationRef & {
	presences: Presence[];
};

/** A hook presence that never linked to an observer session, with its liveness. */
export type UnlinkedPresence = {
	claudeSessionId: string;
	liveness: SessionLiveness;
};

/** What `readLiveness` reports: one liveness per asked session, and every unlinked presence (ended ones included). */
export type LivenessReport = {
	sessions: Record<string, SessionLiveness>;
	unlinked: UnlinkedPresence[];
};

/** One recorded session as `readSessionLog` returns it, before liveness is judged for the project. */
export type RawSessionLog = Omit<SessionLog, "liveness">;

/** One recorded session as `read` returns it. */
export type SessionLog = {
	/** The session's id, the file name without `.jsonl`. */
	sessionId: string;
	/** The session's first `orchestration_began` event exactly as recorded, or null when the agent never reported one (an old log's `session_started` line is no event and reads as none). */
	started: OrchestrationBeganEvent | null;
	/** Every valid event in `seq` order, the `orchestration_began` event included; empty when `unreadable`. */
	events: ObserverEvent[];
	/** Lines that were not valid events of this session and were skipped. */
	skippedLines: number;
	/** The session's liveness by the one rule (`readLiveness`): working, waiting or ended, with how long it has been quiet. */
	liveness: SessionLiveness;
	/** True when the file exists but could not be read. */
	unreadable: boolean;
};

/** What `deleteSession` reports back: it removes an archived session's log for good. */
export type DeleteOutcome = { outcome: "deleted" } | { outcome: "not-found" } | { outcome: "invalid-id"; detail: string };

/** What `archiveSession` reports back. */
export type ArchiveOutcome =
	| { outcome: "archived" }
	| { outcome: "not-found" }
	| { outcome: "live" }
	/** The session's file exists but could not be read, so its liveness cannot be judged and it was not archived. */
	| { outcome: "unreadable" }
	| { outcome: "invalid-id"; detail: string };

/** What `restoreSession` reports back; `restored` carries the session as `read` sees it. */
export type RestoreOutcome =
	| { outcome: "restored"; session: SessionLog }
	| { outcome: "not-found" }
	/** A log with that id already sits in the events folder, so nothing was moved. */
	| { outcome: "exists" }
	| { outcome: "invalid-id"; detail: string };

/** One project's recorded sessions as the listing returns them. */
export type ProjectLog = {
	/** The project's folder name under the app-data root. */
	projectKey: string;
	/** The root the project's newest session reported in `orchestration_began`, exactly as reported; null when no session ever reported one. */
	projectRoot: string | null;
	/** The project's sessions, oldest first; never empty. */
	sessions: SessionLog[];
	/** Hook presence that links to none of the project's sessions, each with its liveness. */
	unlinked: UnlinkedPresence[];
};

/** The identity inputs the server hands records once at startup, for `resolveConversation` to use at the first session-tool call (brief commitment 47). */
export type ConversationBinding = {
	/** The host project's root; names the project whose presence is searched. */
	projectRoot: string;
	/** The server's ancestor process ids, nearest first; a rejected promise counts as none. */
	ancestorPids: Promise<number[]>;
	/** The `CLAUDE_CODE_SESSION_ID` the server started with (the conversation's first id), or null; the fallback identity. */
	claudeSessionId: string | null;
};

/** The one session of this process: its identity, its seq counter and its append queue. */
export type ProcessSession = {
	/** The log id: the conversation's log (brief commitment 29) or a per-process id; stamped on every event and the log file's stem. */
	sessionId: string;
	/** The Claude Code session id the log id was found from, or null when it was not (a host with no conversation id). */
	claudeSessionId: string | null;
	/** Process id stamped on every event, so a recorded event names the process that wrote it. */
	pid: number;
	/** Caches that this log holds an `orchestration_began`, once seen true (filled by `begin` and `move`). */
	beganRecorded: boolean;
	/** Next seq, clock-ordered (brief commitment 30) and strictly increasing within the process. Synchronous, so concurrent callers never share a number. */
	nextSeq: () => number;
	/** Runs `write` after every earlier queued write; a rejected write does not break the chain. */
	enqueue: <T>(write: () => Promise<T>) => Promise<T>;
};

/** The hook events that touch presence (brief commitment #78), derived from the presence schema so the two cannot drift. */
export type HookEventName = Presence["hookEvent"];

/** What one hook call hands `touchPresence` (brief commitments #72, #78, #92). */
export type TouchPresenceInput = {
	/** The project root the hook resolved (brief commitment #89). */
	projectRoot: string;
	/** The Claude Code session id from the hook input. */
	claudeSessionId: string;
	/** The hook that fired. */
	hookEvent: HookEventName;
	/** The state the hook maps to. */
	state: "working" | "waiting" | "ended";
	/** The hook's time, ISO UTC. */
	at: string;
	/** The hook input's `transcript_path`, when it carried one. */
	transcriptPath?: string;
	/** The observer session id the hook parsed from an `aide_orchestration_begin` or `aide_session_event` reply, when it did. */
	linkSessionId?: string;
	/** The hook's `CLAUDE_PID`, stored on the presence so a `/clear` and the server find the conversation by process (brief commitments 33, 47). */
	claudePid?: number;
};

/** What `touchPresence` reports back; it never throws, so every outcome is a value. */
export type TouchOutcome = {
	/** True when the presence file now holds this call's record (false when unchanged or the write failed). */
	written: boolean;
	/** The observer session the merged presence links to, or null while unlinked. */
	linkedSessionId: string | null;
	/** True only when the running observer answered the ping with 2xx. */
	delivered: boolean;
	/** True when the call attempted a ping; false when it was skipped because nothing worth telling the observer changed. */
	pinged: boolean;
	/** The failure message when the presence write failed. */
	detail?: string;
};

/**
 * One log's status as `readStatus` answers it (brief commitments #23, #35): `missing` when no log
 * file exists, `closed` when the newest status line is a `closed` line, else `open`. `closedHow`
 * is present only when `state` is `closed`; `size` is the log's size in bytes (0 when missing).
 */
export type StatusRead = {
	state: "open" | "closed" | "missing";
	closedHow?: ClosedHow;
	size: number;
};

/**
 * One conversation as the check reads it (brief commitments 6, 7, 23): every log id and Claude id
 * the conversation is linked to, the log it is currently writing (the newest presence's
 * `sessionId ?? claudeSessionId`, else its only log; null when it has neither), and its state by the
 * newest status line of that log (`readStatus`; a conversation with no log yet is open). `closedHow`
 * is present only when `state` is `closed`. `liveness` is judged for open conversations only, and not for the caller's own when
 * the listing was given the caller, so a report costs one index read plus one stat per log and one
 * log read per other open conversation; it is null for a closed one and for the caller's own.
 */
export type ConversationStatus = {
	logIds: string[];
	currentLogId: string | null;
	claudeSessionIds: string[];
	state: "open" | "closed";
	closedHow?: ClosedHow;
	liveness: SessionLiveness | null;
};

/** What `readLastHold` reports: the newest hold line of one log is `halted` (open, with its holders) or `halt_cleared` or absent (not open). */
export type HoldRead = { open: true; holders: SessionRef[] } | { open: false };

/** The `orchestration_began` record as `begin` hands it to `store`: the stored-only kind without the envelope. */
export type BeganInput = Omit<OrchestrationBeganEvent, "v" | "ts" | "sessionId" | "seq" | "pid">;

/** A hold line as `appendHold` hands it to `store`: the stored-only kinds `halted` and `halt_cleared`, without the envelope. */
export type HoldInput = Omit<HoldLine, "v" | "ts" | "sessionId" | "seq" | "pid">;
