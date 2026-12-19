import { describe, it, expect } from "vitest";
import edgeBase from "./index.js";

const makeEdge = (overrides: Record<string, unknown> = {}) => ({
	source: "aidemd-mcp",
	target: "aidemd-supervisor/bridge#provides/notice",
	relation: "consumes",
	...overrides,
});

describe("edgeBase", () => {
	it("accepts an edge", () => {
		expect(edgeBase.safeParse(makeEdge()).success).toBe(true);
	});

	it("accepts a deeper reference target", () => {
		const edge = makeEdge({ target: "audits/rabbitmq#provides/audit-website-dead/deadLettersFrom" });
		expect(edgeBase.safeParse(edge).success).toBe(true);
	});

	it.each([
		["a missing source", { source: undefined }],
		["a missing target", { target: undefined }],
		["a missing relation", { relation: undefined }],
		["a target that is not a reference", { target: "aidemd-supervisor/bridge" }],
		["a non-kebab relation", { relation: "Dead Letters" }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(edgeBase.safeParse(makeEdge(overrides)).success).toBe(false);
	});
});
