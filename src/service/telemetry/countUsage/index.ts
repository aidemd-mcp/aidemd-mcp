import { phaseDuration, phasesPerSession, sessionLength, sessionsPerProject } from "@aidemd-mcp/telemetry-contract";

import type { DayTally, SessionEvents, UsageCounts } from "../types/index.js";
import attributeSessions from "./attributeSessions/index.js";
import countSessionsPerProject from "./countSessionsPerProject/index.js";
import mapToolCalls from "./mapToolCalls/index.js";
import measureSession from "./measureSession/index.js";
import pickBucket from "./pickBucket/index.js";
import zeroCounts from "./zeroCounts/index.js";

/**
 * Adds up one finished day into the fixed counts of the contract's version 2,
 * counted as its field descriptions say, from its own lists and bucket edges.
 * Pure: the day, its sessions and the tool tally come from the caller, and no
 * text from any record, and no project beyond its count, reaches the result.
 */
export default function countUsage({
	day,
	sessions,
	tally,
}: {
	day: string;
	sessions: SessionEvents[];
	tally: DayTally;
}): UsageCounts {
	// 1. Start from every key at zero.
	const counts = zeroCounts();

	// 2. Keep the sessions that started on the day, one per session id.
	const attributed = attributeSessions({ day, sessions });

	// 3. Measure each session and add it in.
	for (const session of attributed) {
		const measure = measureSession(session);
		counts.sessions += 1;
		counts.sessionLength[pickBucket({ value: measure.minutes, edges: sessionLength })] += 1;

		let totalRuns = 0;
		for (const [phase, runs] of Object.entries(measure.phaseRuns)) {
			totalRuns += runs;
			if (phase in counts.phases) counts.phases[phase as keyof UsageCounts["phases"]] += runs;
		}
		counts.phasesPerSession[pickBucket({ value: totalRuns, edges: phasesPerSession })] += 1;

		counts.qa.passed += measure.qa.passed;
		counts.qa.issues += measure.qa.issues;

		for (const run of measure.timedRuns) {
			if (!(run.phase in counts.phaseDurations)) continue;
			const durations = counts.phaseDurations[run.phase as keyof UsageCounts["phaseDurations"]];
			durations[pickBucket({ value: run.minutes, edges: phaseDuration })] += 1;
		}
	}

	// 4. Each project that had a counted session adds one to its sessions-per-project bucket.
	const perProject = countSessionsPerProject({ sessions: attributed });
	counts.projects = perProject.length;
	for (const sessionCount of perProject) {
		counts.sessionsPerProject[pickBucket({ value: sessionCount, edges: sessionsPerProject })] += 1;
	}

	// 5. Tool calls fold into the contract's names plus `unknown`.
	counts.toolCalls = mapToolCalls(tally.toolCalls);

	// 6. Agent kinds come from the tally; every contract key stays present.
	counts.agents = { ...counts.agents, ...tally.agents };

	return counts;
}
