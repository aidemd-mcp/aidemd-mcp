import readProcessTable from "./readProcessTable/index.js";
import walkParents from "./walkParents/index.js";

/**
 * Finds the ancestor process ids of `pid`, nearest first, from one read of the
 * process table. Returns `[]` when the table cannot be read; never throws, so a
 * caller loses only the by-process match and falls back to the environment's id
 * (brief commitment 47). The read can take seconds on Windows: start it at
 * launch and await it at first use.
 */
export default async function findAncestorPids({
	pid,
	platform,
}: {
	pid: number;
	platform: NodeJS.Platform;
}): Promise<number[]> {
	const parents = await readProcessTable({ platform });
	return parents === null ? [] : walkParents({ pid, parents });
}
