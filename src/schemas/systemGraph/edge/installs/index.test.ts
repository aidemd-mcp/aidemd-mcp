import { describe, it, expect } from "vitest";
import installsEdge from "./index.js";

const makeEdge = (overrides: Record<string, unknown> = {}) => ({
	source: "audits/worker-api",
	target: "aidemd-mcp#publishes/system-specification-graph-contract",
	relation: "installs",
	...overrides,
});

describe("installsEdge", () => {
	it("accepts its own relation", () => {
		expect(installsEdge.safeParse(makeEdge()).success).toBe(true);
	});

	it.each([
		["another relation", { relation: "consumes" }],
		["relation deadLettersFrom", { relation: "deadLettersFrom" }],
		["a target that is not a publishes reference", { target: "aidemd-mcp#provides/notice" }],
		["a target that is not a reference", { target: "audits/rabbitmq" }],
		["a missing source", { source: undefined }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(installsEdge.safeParse(makeEdge(overrides)).success).toBe(false);
	});
});
