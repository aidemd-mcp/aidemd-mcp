import {
	agents,
	phaseDuration,
	phases,
	phasesPerSession,
	qaVerdicts,
	sessionLength,
	sessionsPerProject,
	toolNames,
} from "@aidemd-mcp/telemetry-contract";

import type { UsageCounts } from "../../types/index.js";

/** One zeroed record over a list of keys. */
function zeroed<Key extends string>(keys: readonly Key[]): Record<Key, number> {
	return Object.fromEntries(keys.map((key) => [key, 0])) as Record<Key, number>;
}

/** The keys of an edge list, in edge order. */
function keysOf<Key extends string>(edges: readonly { key: Key }[]): Key[] {
	return edges.map((edge) => edge.key);
}

/**
 * Every key of `UsageCounts` at 0, taken from the contract's own lists and
 * edges: each phase (in `phases` and, with every duration bucket, in
 * `phaseDurations`), each QA verdict, every tool name plus `unknown`, each
 * agent, every bucket key and the project count. A key the contract does not
 * list never appears, and each phase gets its own duration object.
 */
export default function zeroCounts(): UsageCounts {
	return {
		sessions: 0,
		phases: zeroed(phases),
		qa: zeroed(qaVerdicts),
		toolCalls: zeroed([...toolNames, "unknown"] as const),
		agents: zeroed(agents),
		sessionLength: zeroed(keysOf(sessionLength)),
		phasesPerSession: zeroed(keysOf(phasesPerSession)),
		phaseDurations: Object.fromEntries(
			phases.map((phase) => [phase, zeroed(keysOf(phaseDuration))]),
		) as UsageCounts["phaseDurations"],
		projects: 0,
		sessionsPerProject: zeroed(keysOf(sessionsPerProject)),
	};
}
