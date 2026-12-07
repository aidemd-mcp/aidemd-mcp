import { describe, it, expect } from "vitest";
import {
	agents,
	examplePing,
	phaseDuration,
	phases,
	phasesPerSession,
	qaVerdicts,
	sessionLength,
	sessionsPerProject,
	toolNames,
} from "@aidemd-mcp/telemetry-contract";
import check from "@aidemd-mcp/telemetry-contract/check";
import zeroCounts from "./index.js";

const { schema, installId, day, aidemdVersion, launch, os, node } = examplePing;
const envelope = { schema, installId, day, aidemdVersion, launch, os, node };

describe("zeroCounts", () => {
	it("passes the contract's check once wrapped in the example's envelope", () => {
		expect(check({ ...envelope, ...zeroCounts() })).toMatchObject({ data: expect.anything() });
	});

	it("has every key the contract lists at 0 and no other", () => {
		const counts = zeroCounts();
		const durations = Object.fromEntries(phaseDuration.map((edge) => [edge.key, 0]));
		expect(counts.sessions).toBe(0);
		expect(counts.projects).toBe(0);
		expect(Object.keys(counts.phases)).toEqual([...phases]);
		expect(Object.values(counts.phases).every((n) => n === 0)).toBe(true);
		expect(Object.keys(counts.qa).sort()).toEqual([...qaVerdicts].sort());
		expect(Object.keys(counts.toolCalls).sort()).toEqual([...toolNames, "unknown"].sort());
		expect(Object.values(counts.toolCalls).every((n) => n === 0)).toBe(true);
		expect(Object.keys(counts.agents).sort()).toEqual([...agents].sort());
		expect(Object.keys(counts.sessionLength).sort()).toEqual(sessionLength.map((edge) => edge.key).sort());
		expect(Object.keys(counts.phasesPerSession).sort()).toEqual(phasesPerSession.map((edge) => edge.key).sort());
		expect(Object.keys(counts.sessionsPerProject).sort()).toEqual(sessionsPerProject.map((edge) => edge.key).sort());
		expect(Object.keys(counts.phaseDurations)).toEqual([...phases]);
		for (const phase of phases) expect(counts.phaseDurations[phase]).toEqual(durations);
		const leaves = (value: unknown): number[] =>
			typeof value === "number" ? [value] : Object.values(value as object).flatMap(leaves);
		expect(leaves(counts).every((n) => n === 0)).toBe(true);
	});

	it("does not share one duration object between phases", () => {
		const counts = zeroCounts();
		expect(counts.phaseDurations.spec).not.toBe(counts.phaseDurations.plan);
	});
});
