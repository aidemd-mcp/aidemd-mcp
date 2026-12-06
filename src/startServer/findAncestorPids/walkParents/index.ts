/** Most parents followed from the starting pid; a deeper chain is cut off. */
const MAX_STEPS = 16;

/**
 * Follows `parents` from `pid` upward and returns the ancestor pids nearest
 * first, `pid` itself excluded. Stops at a missing parent, pid 0, a pid already
 * seen (a cycle, or a reused pid) or after 16 steps. Every wrapper between the
 * process and its Claude Code process stays in the chain: nothing is named or
 * filtered here.
 */
export default function walkParents({ pid, parents }: { pid: number; parents: Map<number, number> }): number[] {
	const ancestors: number[] = [];
	const seen = new Set<number>([pid]);
	let current = pid;
	while (ancestors.length < MAX_STEPS) {
		const parent = parents.get(current);
		if (parent === undefined || parent === 0 || seen.has(parent)) break;
		ancestors.push(parent);
		seen.add(parent);
		current = parent;
	}
	return ancestors;
}
