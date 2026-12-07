import { describe, it, expect } from "vitest";
import { examplePing, knownVersions } from "@aidemd-mcp/telemetry-contract";
import check from "@aidemd-mcp/telemetry-contract/check";
import type { RuntimeFacts, UsageCounts } from "@/service/telemetry/types/index.js";
import buildPayload from "./index.js";

const GUIDE_SECTION_5_KEYS = [
	"schema",
	"installId",
	"day",
	"aidemdVersion",
	"launch",
	"os",
	"node",
	"sessions",
	"phases",
	"qa",
	"toolCalls",
	"agents",
	"sessionLength",
	"phasesPerSession",
	"phaseDurations",
	"projects",
	"sessionsPerProject",
];

function makeRuntime(overrides: Partial<RuntimeFacts> = {}): RuntimeFacts {
	const { aidemdVersion, launch, os, node } = examplePing;
	return { aidemdVersion, launch, os, node, ...overrides };
}

function makeCounts(overrides: Partial<UsageCounts> = {}): UsageCounts {
	const { sessions, phases, qa, toolCalls, agents, sessionLength, phasesPerSession, phaseDurations, projects, sessionsPerProject } = examplePing;
	return { sessions, phases, qa, toolCalls, agents, sessionLength, phasesPerSession, phaseDurations, projects, sessionsPerProject, ...overrides };
}

function build(runtime: RuntimeFacts = makeRuntime(), counts: UsageCounts = makeCounts()) {
	return buildPayload({ day: examplePing.day, installId: examplePing.installId, runtime, counts });
}

describe("buildPayload", () => {
	it("rebuilds the contract's example ping from its parts", () => {
		expect(build()).toEqual(examplePing);
	});

	it("lists keys in the order of the contract guide's section 5", () => {
		expect(Object.keys(build())).toEqual(GUIDE_SECTION_5_KEYS);
	});

	it("produces a ping the contract's check accepts", () => {
		const result = check(build());
		expect(result.error).toBeUndefined();
		expect(result.data).toEqual(build());
	});

	it("sends a version the contract still knows", () => {
		expect(knownVersions).toContain(build().schema);
	});

	it("carries projects and sessionsPerProject through", () => {
		const counts = makeCounts({ projects: 3 });
		const payload = build(makeRuntime(), counts);
		expect(payload.projects).toBe(3);
		expect(payload.sessionsPerProject).toEqual(counts.sessionsPerProject);
	});

	it("drops an extra property planted on counts", () => {
		const counts = { ...makeCounts(), leaked: "secret" } as UsageCounts;
		const payload = build(makeRuntime(), counts);
		expect(payload).not.toHaveProperty("leaked");
		expect(Object.keys(payload)).toEqual(GUIDE_SECTION_5_KEYS);
	});

	it("drops an extra property planted on runtime", () => {
		const runtime = { ...makeRuntime(), hostname: "my-box" } as RuntimeFacts;
		const payload = build(runtime);
		expect(payload).not.toHaveProperty("hostname");
		expect(Object.keys(payload)).toEqual(GUIDE_SECTION_5_KEYS);
	});

	it("passes a null install id through for the status preview", () => {
		const payload = buildPayload({ day: examplePing.day, installId: null, runtime: makeRuntime(), counts: makeCounts() });
		expect(payload.installId).toBeNull();
	});
});
