import clockSeq from "@/service/session/records/shared/statusLine/clockSeq/index.js";
import isClosedRecord from "@/service/session/records/shared/isClosedRecord/index.js";
import isIsoDateTime from "@/service/session/records/shared/isIsoDateTime/index.js";
import isSessionId from "@/util/runtimePaths/shared/isSessionId/index.js";
import type { ClosedHow, ReopenedBy, StartedBy } from "@/service/session/types/index.js";

const STARTED_BY: readonly StartedBy[] = ["hook", "server"];
const CLOSED_HOW: readonly ClosedHow[] = ["end_hook", "other_session"];
const REOPENED_BY: readonly ReopenedBy[] = ["prompt", "tool_call", "report", "session_start"];

const ENVELOPE_KEYS = ["v", "ts", "sessionId", "seq", "pid"] as const;
const STARTED_KEYS = [...ENVELOPE_KEYS, "kind", "by", "claudeSessionId"] as const;
const CLOSED_KEYS = [...ENVELOPE_KEYS, "kind", "how", "bySessionId"] as const;
const REOPENED_KEYS = [...ENVELOPE_KEYS, "kind", "by"] as const;

/**
 * The log version every line built here carries. It equals the schema's
 * `SCHEMA_VERSION`; an agreement test holds the two together, because this file
 * cannot import the schema (it would load zod).
 */
export const LOG_VERSION = 2;

/** The server-stamped fields every stored line carries, as in the schema's envelope. */
export type Envelope = {
	v: typeof LOG_VERSION;
	ts: string;
	sessionId: string;
	seq: number;
	pid: number;
};

/** The fields of a `started`, `closed` or `reopened` line, without the envelope. */
export type StatusFields =
	| { kind: "started"; by: StartedBy; claudeSessionId?: string }
	| { kind: "closed"; how: ClosedHow; bySessionId?: string }
	| { kind: "reopened"; by: ReopenedBy };

/** The fields of a `cleared` or `compacted` line, without the envelope. */
export type NoteFields =
	| { kind: "cleared"; fromClaudeSessionId: string; toClaudeSessionId: string }
	| { kind: "compacted" };

/** One status line as the log stores it: the envelope plus the status kind's fields. */
export type StatusLine = Envelope & StatusFields;

/** Any line this contract builds: a status line, or a `cleared` or `compacted` note. */
export type BuiltLine = Envelope & (StatusFields | NoteFields);

/**
 * Builds one complete stored line for `started`, `closed`, `reopened`, `cleared`
 * or `compacted`: the envelope (`v` = `LOG_VERSION`, `ts` from `now`, `sessionId`
 * = the log id, `seq` from `clockSeq`, `pid`) followed by `fields`, in the key
 * order the schema's output uses. The caller passes `floor` (the last seq of the
 * process) when it is the server; a hook passes none. It never validates `fields`:
 * the type carries the shape, and the agreement test holds every output to the
 * schema.
 */
export function build({
	logId,
	pid,
	now,
	floor,
	fields,
}: {
	logId: string;
	pid: number;
	now: number;
	floor?: number;
	fields: StatusFields | NoteFields;
}): BuiltLine {
	return {
		v: LOG_VERSION,
		ts: new Date(now).toISOString(),
		sessionId: logId,
		seq: clockSeq({ now, floor }),
		pid,
		...fields,
	};
}

/**
 * Checks a parsed JSON value against the stored status line shapes. Returns a
 * new object with the keys in schema order (absent or `undefined` optional keys
 * left out) for a `started`, `closed` or `reopened` line, and null for anything
 * else: another kind, a key outside the kind's shape, a version other than 2, an
 * envelope field that does not fit, an unknown `by` or `how`, an id that is not
 * a safe session id, or a `closed` line that names `bySessionId` other than
 * exactly when `how` is `other_session`. It never throws. It agrees with the
 * zod `schema` on the three status kinds, which an agreement test holds.
 */
export function parse(value: unknown): StatusLine | null {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
	const kind = (value as Record<string, unknown>).kind;
	if (kind === "started") return parseStarted(value);
	if (kind === "closed") return parseClosed(value);
	if (kind === "reopened") return parseReopened(value);
	return null;
}

function parseStarted(value: object): StatusLine | null {
	if (!isClosedRecord(value, STARTED_KEYS)) return null;
	const envelope = parseEnvelope(value);
	if (envelope === null) return null;
	const { by, claudeSessionId } = value;
	if (!isMember(STARTED_BY, by)) return null;
	if (claudeSessionId !== undefined && !isId(claudeSessionId)) return null;
	return {
		...envelope,
		kind: "started",
		by,
		...(claudeSessionId !== undefined ? { claudeSessionId } : {}),
	};
}

function parseClosed(value: object): StatusLine | null {
	if (!isClosedRecord(value, CLOSED_KEYS)) return null;
	const envelope = parseEnvelope(value);
	if (envelope === null) return null;
	const { how, bySessionId } = value;
	if (!isMember(CLOSED_HOW, how)) return null;
	if (bySessionId !== undefined && !isId(bySessionId)) return null;
	if ((how === "other_session") !== (bySessionId !== undefined)) return null;
	return {
		...envelope,
		kind: "closed",
		how,
		...(bySessionId !== undefined ? { bySessionId } : {}),
	};
}

function parseReopened(value: object): StatusLine | null {
	if (!isClosedRecord(value, REOPENED_KEYS)) return null;
	const envelope = parseEnvelope(value);
	if (envelope === null) return null;
	const { by } = value;
	if (!isMember(REOPENED_BY, by)) return null;
	return { ...envelope, kind: "reopened", by };
}

/** The envelope of a record already known to be closed over its kind's keys, or null when a field does not fit. */
function parseEnvelope(value: Record<string, unknown>): Envelope | null {
	const { v, ts, sessionId, seq, pid } = value;
	if (v !== LOG_VERSION) return null;
	if (typeof ts !== "string" || !isIsoDateTime(ts)) return null;
	if (!isId(sessionId)) return null;
	if (!isPositiveInteger(seq) || !isPositiveInteger(pid)) return null;
	return { v, ts, sessionId, seq, pid };
}

/** True for a string that is one safe session id. */
function isId(value: unknown): value is string {
	return typeof value === "string" && isSessionId(value);
}

/** True for an integer of at least 1, the rule of the schema's `seq` and `pid`. */
function isPositiveInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

/** True when `value` is one of `list`, narrowing it to the list's element type. */
function isMember<T extends string>(list: readonly T[], value: unknown): value is T {
	return typeof value === "string" && (list as readonly string[]).includes(value);
}
