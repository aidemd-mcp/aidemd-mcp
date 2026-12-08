import type { PortState } from "../../types/index.js";

/**
 * One `observer scan` line for one port, exactly as the spec words it: free, an observer (with its
 * version and process id, `unknown version` and `unknown` when it did not say, and ` (the recorded
 * observer)` when `recordPort` is this port), an observer that would not answer our token, or
 * another program. `recordPort` is the port the caller found to hold the recorded observer (null
 * when none does); the caller decides that from the record's pid, this only prints it. Never
 * carries a token.
 */
export default function formatLine({
	port,
	state,
	recordPort,
}: {
	port: number;
	state: PortState;
	recordPort: number | null;
}): string {
	if (state.kind === "free") return `${port}  free`;
	if (state.kind === "other") return `${port}  in use by another program`;
	if (state.version === null) return `${port}  observer, not answering this user's token`;

	const pid = state.pid === null ? "unknown" : String(state.pid);
	return `${port}  observer ${state.version}, process ${pid}${port === recordPort ? " (the recorded observer)" : ""}`;
}
