import findNewestLine from "@/service/session/records/shared/findNewestLine/index.js";
import { schema } from "@/service/session/records/shared/schema/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import type { HoldRead } from "@/service/session/records/types/index.js";

/**
 * The state of one session's hold, from the newest `halted` or `halt_cleared` line of its live log
 * (brief commitment 16): `halted` is open with that line's holders, `halt_cleared` is not open. A
 * log with no hold line, a log that does not exist, an unsafe id or key, and a log that cannot be
 * read all read as not open: the check then writes a fresh `halted` if it still finds holders. The
 * log is read backwards in chunks, and a line that cannot be a hold line is skipped on its raw bytes
 * without being parsed, so a log with no hold line costs one cheap pass over its bytes, not a parse
 * and a schema check per line. Never throws, never writes.
 */
export default async function readLastHold({
	projectKey,
	logId,
}: {
	projectKey: string;
	logId: string;
}): Promise<HoldRead> {
	let path: string;
	try {
		path = resolveSessionLog({ projectKey, sessionId: logId });
	} catch {
		return { open: false };
	}

	const { found } = await findNewestLine({
		path,
		mayMatch,
		pick: (json): HoldRead | null => {
			if (!isHoldKind(json)) return null;
			const parsed = schema.safeParse(json);
			if (!parsed.success) return null;
			const line = parsed.data;
			if (line.kind === "halted") return { open: true, holders: line.holders };
			return line.kind === "halt_cleared" ? { open: false } : null;
		},
	});
	return found ?? { open: false };
}

const HOLD_MARK = Buffer.from("halt");
const ESCAPE = 0x5c;

/**
 * False only for a line that cannot be a hold line: both hold kinds spell `halt`, and a line holding
 * a backslash (a JSON escape could spell the kind another way) is always parsed, so no hold line is skipped.
 */
function mayMatch(bytes: Buffer): boolean {
	return bytes.includes(HOLD_MARK) || bytes.includes(ESCAPE);
}

/** True for a parsed line whose `kind` is a hold kind, so every other line skips the schema check. */
function isHoldKind(json: unknown): boolean {
	if (typeof json !== "object" || json === null) return false;
	const { kind } = json as { kind?: unknown };
	return kind === "halted" || kind === "halt_cleared";
}
