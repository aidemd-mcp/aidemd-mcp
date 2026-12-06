import findNewestLine from "@/service/session/records/shared/findNewestLine/index.js";
import { parse } from "@/service/session/records/shared/statusLine/index.js";
import type { StatusRead } from "@/service/session/records/types/index.js";

/**
 * Reads one log backwards and answers with its newest status line: `closed` (with its `closedHow`)
 * when that line is a `closed` line, else `open`. The newest is the last in file order (brief
 * commitment 22). Reports, holds, moves, notes, cut-off and malformed lines are skipped; a log with
 * no status line at all, or one that cannot be read, is `open` (commitment 23). `size` is the file
 * size when it was opened, the stamp the caller stores. Never throws. Zod-free, because the hook
 * calls it.
 */
export default async function scanNewestStatus({ path }: { path: string }): Promise<StatusRead> {
	const { found, size } = await findNewestLine({
		path,
		pick: (json): Pick<StatusRead, "state" | "closedHow"> | null => {
			const line = parse(json);
			if (line === null) return null;
			return line.kind === "closed" ? { state: "closed", closedHow: line.how } : { state: "open" };
		},
	});
	return { ...(found ?? { state: "open" as const }), size };
}
