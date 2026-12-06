import isClosedRecord from "@/service/session/records/shared/isClosedRecord/index.js";
import isSessionId from "@/util/runtimePaths/shared/isSessionId/index.js";
import type { ClosedHow } from "@/service/session/types/index.js";

const INDEX_KEYS = ["v", "logs"] as const;
const ENTRY_KEYS = ["status", "closedHow", "size"] as const;
const CLOSED_HOW: readonly ClosedHow[] = ["end_hook", "other_session"];

/** The version of the project status index file; a file with another `v` is treated as absent. */
export const INDEX_VERSION = 1;

/**
 * What the index remembers of one session log: its status, how it closed (only when `closed`) and the
 * log's size in bytes when the entry was written, the stamp that decides whether the entry may be
 * trusted (brief commitment 35).
 */
export type IndexEntry = {
	status: "open" | "closed";
	closedHow?: ClosedHow;
	size: number;
};

/**
 * The project status index, `<app-data root>/<projectKey>/status-index.json`: one entry per session
 * log, keyed by log id. A validated cache of each log's newest status line, never the truth: an entry
 * counts only while its `size` equals the log's current size (brief commitment 35). Zod-free
 * contract file: named exports only, because the hook reads and writes it.
 */
export type StatusIndex = {
	v: typeof INDEX_VERSION;
	logs: Record<string, IndexEntry>;
};

/**
 * Checks a parsed JSON value against the index shape. Returns a new index with every entry copied in
 * key order (an absent `closedHow` left out), or null for anything else: another version, a key
 * outside the shape, a log id that is not a safe session id, a status other than `open` or `closed`,
 * a `closedHow` that is unknown or sits on an open entry, a `closed` entry with no `closedHow`, or a
 * size that is not a non-negative safe integer. Never throws.
 */
export function parse(value: unknown): StatusIndex | null {
	if (!isClosedRecord(value, INDEX_KEYS)) return null;
	const { v, logs } = value;
	if (v !== INDEX_VERSION) return null;
	if (typeof logs !== "object" || logs === null || Array.isArray(logs)) return null;
	const entries: Record<string, IndexEntry> = {};
	for (const [logId, raw] of Object.entries(logs)) {
		if (!isSessionId(logId)) return null;
		const entry = parseEntry(raw);
		if (entry === null) return null;
		entries[logId] = entry;
	}
	return { v: INDEX_VERSION, logs: entries };
}

function parseEntry(value: unknown): IndexEntry | null {
	if (!isClosedRecord(value, ENTRY_KEYS)) return null;
	const { status, closedHow, size } = value;
	if (status !== "open" && status !== "closed") return null;
	if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) return null;
	if (status === "open") {
		return closedHow === undefined ? { status, size } : null;
	}
	if (typeof closedHow !== "string" || !(CLOSED_HOW as readonly string[]).includes(closedHow)) return null;
	return { status, closedHow: closedHow as ClosedHow, size };
}
