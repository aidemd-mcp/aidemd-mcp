import { describe, it, expect } from "vitest";
import * as z from "zod";
import edge from "./index.js";

const makeEdge = (overrides: Record<string, unknown> = {}) => ({
	source: "aidemd-mcp",
	target: "aidemd-supervisor/bridge#provides/notice",
	relation: "consumes",
	...overrides,
});

const makeInstalls = (overrides: Record<string, unknown> = {}) =>
	makeEdge({ target: "aidemd-mcp#publishes/system-specification-graph-contract", relation: "installs", ...overrides });

describe("edge", () => {
	it("accepts the consumes edge", () => {
		expect(edge.safeParse(makeEdge()).success).toBe(true);
	});

	it("accepts the enqueues edge", () => {
		const value = makeEdge({ source: "audits/worker-api", target: "audits/rabbitmq#provides/audit-website", relation: "enqueues" });
		expect(edge.safeParse(value).success).toBe(true);
	});

	it.each([["consumes"], ["enqueues"], ["dequeues"]])("accepts relation %s", (relation) => {
		expect(edge.safeParse(makeEdge({ relation })).success).toBe(true);
	});

	it("accepts the installs edge", () => {
		expect(edge.safeParse(makeInstalls()).success).toBe(true);
	});

	it.each([
		["relation deadLettersFrom", makeEdge({ relation: "deadLettersFrom" })],
		["a target that is not a port reference", makeEdge({ target: "aidemd-supervisor/bridge" })],
		["a deeper reference target", makeEdge({ target: "audits/rabbitmq#provides/audit-website-dead/deadLettersFrom" })],
		["a missing source", makeEdge({ source: undefined })],
		["an unknown field", makeEdge({ extra: 1 })],
		["a missing relation", makeEdge({ relation: undefined })],
		["consumes with a publishes target", makeEdge({ target: "aidemd-mcp#publishes/system-specification-graph-contract" })],
		["enqueues with a publishes target", makeEdge({ relation: "enqueues", target: "aidemd-mcp#publishes/system-specification-graph-contract" })],
		["dequeues with a publishes target", makeEdge({ relation: "dequeues", target: "aidemd-mcp#publishes/system-specification-graph-contract" })],
		["installs with a provides target", makeInstalls({ target: "aidemd-supervisor/bridge#provides/notice" })],
	])("refuses %s", (_name, value) => {
		expect(edge.safeParse(value).success).toBe(false);
	});

	it("emits a oneOf of four closed objects, in order, with no allOf", () => {
		const emitted = z.toJSONSchema(edge) as unknown as {
			oneOf?: { additionalProperties: boolean; properties: { relation: { const: string } } }[];
			anyOf?: unknown;
			allOf?: unknown;
		};
		expect(emitted.allOf).toBeUndefined();
		expect(emitted.oneOf).toHaveLength(4);
		expect(emitted.oneOf!.map((branch) => branch.properties.relation.const)).toEqual(["consumes", "enqueues", "dequeues", "installs"]);
		expect(emitted.oneOf!.every((branch) => branch.additionalProperties === false)).toBe(true);
	});
});
