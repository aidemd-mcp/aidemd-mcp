import isVersionBehind from "@/util/isVersionBehind/index.js";

/**
 * The line `observer start` adds after "already running" when the running observer is older than
 * this install: the way to switch is stop, then start. Null when the running version is the same,
 * newer or unparseable (`"unknown"` included), so there is nothing to say.
 */
export default function formatOlderNote({ running, installed }: { running: string; installed: string }): string | null {
	if (!isVersionBehind(running, installed)) return null;
	return (
		`It runs version ${running}, older than this install (${installed}). ` +
		`Run aidemd-mcp observer stop, then aidemd-mcp observer start to switch to ${installed}.`
	);
}
