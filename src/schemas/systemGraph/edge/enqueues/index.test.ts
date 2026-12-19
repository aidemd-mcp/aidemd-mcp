import { describe, it, expect } from "vitest";
import enqueuesEdge from "./index.js";

const makeEdge = (overrides: Record<string, unknown> = {}) => ({
	source: "audits/worker-api",
	target: "audits/rabbitmq#provides/audit-website",
	relation: "enqueues",
	...overrides,
});

describe("enqueuesEdge", () => {
	it("accepts its own relation", () => {
		expect(enqueuesEdge.safeParse(makeEdge()).success).toBe(true);
	});

	it.each([
		["another relation", { relation: "dequeues" }],
		["relation deadLettersFrom", { relation: "deadLettersFrom" }],
		["a target that is not a provides reference", { target: "audits/rabbitmq#publishes/audit-website" }],
		["a target that is not a reference", { target: "audits/rabbitmq" }],
		["a missing source", { source: undefined }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(enqueuesEdge.safeParse(makeEdge(overrides)).success).toBe(false);
	});
});
