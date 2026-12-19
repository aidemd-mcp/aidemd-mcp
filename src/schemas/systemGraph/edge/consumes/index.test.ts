import { describe, it, expect } from "vitest";
import consumesEdge from "./index.js";

const makeEdge = (overrides: Record<string, unknown> = {}) => ({
	source: "audits/worker-api",
	target: "aidemd-supervisor/bridge#provides/notice",
	relation: "consumes",
	...overrides,
});

describe("consumesEdge", () => {
	it("accepts its own relation", () => {
		expect(consumesEdge.safeParse(makeEdge()).success).toBe(true);
	});

	it.each([
		["another relation", { relation: "enqueues" }],
		["relation deadLettersFrom", { relation: "deadLettersFrom" }],
		["a target that is not a provides reference", { target: "audits/rabbitmq#publishes/audit-website" }],
		["a target that is not a reference", { target: "audits/rabbitmq" }],
		["a missing source", { source: undefined }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(consumesEdge.safeParse(makeEdge(overrides)).success).toBe(false);
	});
});
