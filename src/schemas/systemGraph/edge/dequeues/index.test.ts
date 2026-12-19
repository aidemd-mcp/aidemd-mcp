import { describe, it, expect } from "vitest";
import dequeuesEdge from "./index.js";

const makeEdge = (overrides: Record<string, unknown> = {}) => ({
	source: "audits/worker-api",
	target: "audits/rabbitmq#provides/audit-website",
	relation: "dequeues",
	...overrides,
});

describe("dequeuesEdge", () => {
	it("accepts its own relation", () => {
		expect(dequeuesEdge.safeParse(makeEdge()).success).toBe(true);
	});

	it.each([
		["another relation", { relation: "consumes" }],
		["relation deadLettersFrom", { relation: "deadLettersFrom" }],
		["a target that is not a provides reference", { target: "audits/rabbitmq#publishes/audit-website" }],
		["a target that is not a reference", { target: "audits/rabbitmq" }],
		["a missing source", { source: undefined }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(dequeuesEdge.safeParse(makeEdge(overrides)).success).toBe(false);
	});
});
