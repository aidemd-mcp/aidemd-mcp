import { readdir, readFile } from "node:fs/promises";
import parseStat from "./parseStat/index.js";

/**
 * Builds the pid -> parent pid map from `/proc/<pid>/stat` of every numeric
 * entry of `/proc`. A process that exits between the listing and its read has
 * no stat file any more: it is left out, which is what the table means by it.
 * Rejects when `/proc` itself cannot be listed. Null when no entry parsed.
 */
export default async function readProc(): Promise<Map<number, number> | null> {
	const entries = await readdir("/proc");
	const parents = new Map<number, number>();
	await Promise.all(
		entries
			.filter((entry) => /^\d+$/.test(entry))
			.map(async (entry) => {
				const stat = await readFile(`/proc/${entry}/stat`, "utf8").catch(() => null);
				if (stat === null) return;
				const parent = parseStat({ stat });
				if (parent !== null) parents.set(Number(entry), parent);
			}),
	);
	return parents.size > 0 ? parents : null;
}
