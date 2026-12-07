import { describe, it, expect } from "vitest";
import { examplePing, phases, toolNames } from "@aidemd-mcp/telemetry-contract";
import check from "@aidemd-mcp/telemetry-contract/check";
import type { ObserverEvent } from "@/types/index.js";
import type { DayTally, SessionEvents } from "../types/index.js";
import countUsage from "./index.js";

const DAY = "2026-12-01";
const EMPTY_TALLY: DayTally = { toolCalls: {}, agents: { "claude-code": 0, cursor: 0, other: 0 } };
const { schema, installId, day, aidemdVersion, launch, os, node } = examplePing;
const envelope = { schema, installId, day, aidemdVersion, launch, os, node };

let seq = 0;
function makeEvent(kind: string, minute: number, overrides: Record<string, unknown> = {}): ObserverEvent {
	seq += 1;
	return {
		v: 2,
		ts: new Date(Date.UTC(2026, 11, 1, 10, minute)).toISOString(),
		sessionId: "s",
		seq,
		pid: 1,
		kind,
		...overrides,
	} as ObserverEvent;
}

/** A session of `minutes` length in `project` that starts `phaseCount` unfinished phases. */
function makeSession(sessionId: string, minutes: number, phaseCount: number, project = 1): SessionEvents {
	const events: ObserverEvent[] = [makeEvent("prompt", 0, { sessionId, text: "hello" })];
	for (let i = 0; i < phaseCount; i += 1) {
		events.push(
			makeEvent("phase_started", 1, { sessionId, pipeline: "p", phase: "build", agent: "a", module: `m${i}` }),
		);
	}
	events.push(makeEvent("prompt", minutes, { sessionId, text: "bye" }));
	return { sessionId, project, events };
}

function nonZero(record: Record<string, number>) {
	return Object.fromEntries(Object.entries(record).filter(([, n]) => n !== 0));
}

function sum(record: Record<string, number>) {
	return Object.values(record).reduce((total, n) => total + n, 0);
}

describe("countUsage", () => {
	it("gives the same output for the same input twice", () => {
		const input = {
			day: DAY,
			sessions: [makeSession("a", 12, 3)],
			tally: { ...EMPTY_TALLY, toolCalls: { aide_read: 4 } },
		};
		expect(countUsage(input)).toEqual(countUsage(input));
	});

	it("buckets two sessions of 12 and 50 minutes with 3 and 9 phases", () => {
		const counts = countUsage({
			day: DAY,
			sessions: [makeSession("a", 12, 3), makeSession("b", 50, 9)],
			tally: EMPTY_TALLY,
		});
		expect(counts.sessions).toBe(2);
		expect(nonZero(counts.sessionLength)).toEqual({ "5-15m": 1, "15-60m": 1 });
		expect(nonZero(counts.phasesPerSession)).toEqual({ "3-5": 1, "6-10": 1 });
		expect(counts.phases.build).toBe(12);
	});

	it("gives every key at zero for an empty day", () => {
		const counts = countUsage({ day: DAY, sessions: [], tally: EMPTY_TALLY });
		expect(counts.sessions).toBe(0);
		expect(counts.projects).toBe(0);
		expect(Object.keys(counts.phases)).toEqual([...phases]);
		expect(Object.keys(counts.phaseDurations)).toEqual([...phases]);
		expect(Object.keys(counts.toolCalls).sort()).toEqual([...toolNames, "unknown"].sort());
		expect(Object.keys(counts.sessionLength)).toHaveLength(5);
		expect(Object.keys(counts.phasesPerSession)).toHaveLength(5);
		expect(Object.keys(counts.sessionsPerProject)).toHaveLength(4);
		const leaves = (value: unknown): number[] =>
			typeof value === "number" ? [value] : Object.values(value as object).flatMap(leaves);
		expect(leaves(counts).every((n) => n === 0)).toBe(true);
	});

	it("folds the tool tally into the contract's names and unknown, and passes agents through", () => {
		const counts = countUsage({
			day: DAY,
			sessions: [],
			tally: {
				toolCalls: { aide_read: 40, made_up: 2, unknown: 1 },
				agents: { "claude-code": 2, cursor: 1, other: 0 },
			},
		});
		expect(counts.toolCalls.aide_read).toBe(40);
		expect(counts.toolCalls.unknown).toBe(3);
		expect(counts.agents).toEqual({ "claude-code": 2, cursor: 1, other: 0 });
	});

	it("counts QA verdicts, drops a phase the contract does not list and times finished runs", () => {
		const events = [
			makeEvent("phase_started", 0, { pipeline: "p", phase: "plan", agent: "a", module: "m" }),
			makeEvent("phase_finished", 4, { pipeline: "p", phase: "plan", agent: "a", module: "m" }),
			makeEvent("phase_started", 5, { pipeline: "p", phase: "build", agent: "a", module: "m" }),
			makeEvent("phase_started", 6, { pipeline: "p", phase: "deploy", agent: "a", module: "m" }),
			makeEvent("phase_finished", 9, { pipeline: "p", phase: "deploy", agent: "a", module: "m" }),
			makeEvent("qa_verdict", 7, { pipeline: "p", module: "m", verdict: "passed" }),
			makeEvent("qa_verdict", 8, { pipeline: "p", module: "m", verdict: "issues" }),
		];
		const counts = countUsage({
			day: DAY,
			sessions: [{ sessionId: "s", project: 1, events }],
			tally: EMPTY_TALLY,
		});
		expect(nonZero(counts.phases)).toEqual({ plan: 1, build: 1 });
		expect(counts.phases).not.toHaveProperty("deploy");
		expect(counts.phaseDurations).not.toHaveProperty("deploy");
		expect(counts.qa).toEqual({ passed: 1, issues: 1 });
		expect(nonZero(counts.phaseDurations.plan)).toEqual({ "1-5m": 1 });
		expect(nonZero(counts.phaseDurations.build)).toEqual({});
		// the unlisted phase still counts toward phases per session: plan, build, deploy
		expect(counts.phasesPerSession["3-5"]).toBe(1);
	});

	it("carries no text from the records into the result", () => {
		const events = [
			makeEvent("prompt", 0, { text: "SECRET-PROMPT" }),
			makeEvent("phase_started", 1, {
				pipeline: "p-task-slug", phase: "build", agent: "a", module: "C:/Users/me/secret-project",
			}),
			makeEvent("error", 2, { message: "ENOENT secret error text" }),
		];
		const counts = countUsage({
			day: DAY,
			sessions: [{ sessionId: "s", project: 31337, events }],
			tally: EMPTY_TALLY,
		});
		const json = JSON.stringify(counts);
		for (const leak of ["SECRET-PROMPT", "p-task-slug", "secret-project", "C:/Users", "ENOENT", "secret error", "31337"]) {
			expect(json).not.toContain(leak);
		}
	});

	describe("projects", () => {
		it("counts two sessions in one project and one in another as two projects", () => {
			const counts = countUsage({
				day: DAY,
				sessions: [makeSession("a", 3, 0, 1), makeSession("b", 3, 0, 1), makeSession("c", 3, 0, 2)],
				tally: EMPTY_TALLY,
			});
			expect(counts.projects).toBe(2);
			expect(counts.sessionsPerProject).toEqual({ "1": 1, "2-3": 1, "4-10": 0, "11+": 0 });
		});

		it("counts a session merged from two entries for the project that holds its first event", () => {
			const first = { sessionId: "m", project: 1, events: [makeEvent("prompt", 0), makeEvent("prompt", 1)] };
			const later = { sessionId: "m", project: 2, events: [makeEvent("prompt", 2)] };
			const counts = countUsage({
				day: DAY,
				sessions: [later, first, makeSession("other", 3, 0, 2)],
				tally: EMPTY_TALLY,
			});
			expect(counts.sessions).toBe(2);
			expect(counts.projects).toBe(2);
			expect(counts.sessionsPerProject).toEqual({ "1": 2, "2-3": 0, "4-10": 0, "11+": 0 });
		});

		it("adds no project for a session attributed to another day", () => {
			const events = [
				{ ...makeEvent("prompt", 0), ts: "2026-11-30T23:59:00.000Z" } as ObserverEvent,
				makeEvent("prompt", 5),
			];
			const counts = countUsage({
				day: DAY,
				sessions: [{ sessionId: "late", project: 9, events }, makeSession("a", 3, 0, 1)],
				tally: EMPTY_TALLY,
			});
			expect(counts.sessions).toBe(1);
			expect(counts.projects).toBe(1);
		});

		it("puts 11 sessions of one project in the 11+ bucket", () => {
			const sessions = Array.from({ length: 11 }, (_, i) => makeSession(`s${i}`, 2, 0, 5));
			const counts = countUsage({ day: DAY, sessions, tally: EMPTY_TALLY });
			expect(counts.projects).toBe(1);
			expect(nonZero(counts.sessionsPerProject)).toEqual({ "11+": 1 });
		});
	});

	describe("sums", () => {
		const fixtures: [string, SessionEvents[]][] = [
			["no sessions", []],
			["one session", [makeSession("a", 12, 3, 1)]],
			["spread over projects", [makeSession("a", 2, 0, 1), makeSession("b", 70, 12, 1), makeSession("c", 200, 7, 2), makeSession("d", 20, 1, 3)]],
		];
		it.each(fixtures)("histograms add up to sessions and projects (%s)", (_name, sessions) => {
			const counts = countUsage({ day: DAY, sessions, tally: EMPTY_TALLY });
			expect(sum(counts.sessionLength)).toBe(counts.sessions);
			expect(sum(counts.phasesPerSession)).toBe(counts.sessions);
			expect(sum(counts.sessionsPerProject)).toBe(counts.projects);
		});
	});

	it("passes the contract's check wrapped in the example's envelope", () => {
		const counts = countUsage({
			day: DAY,
			sessions: [makeSession("a", 12, 3, 1), makeSession("b", 50, 9, 2)],
			tally: { toolCalls: { aide_read: 3, zzz: 1 }, agents: { "claude-code": 1, cursor: 0, other: 0 } },
		});
		expect(check({ ...envelope, ...counts })).toMatchObject({ data: expect.anything() });
	});
});
