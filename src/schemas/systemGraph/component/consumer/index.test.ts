import { describe, it, expect } from "vitest";
import consumer from "./index.js";

const makeConsumer = (overrides: Record<string, unknown> = {}) => ({
	name: "AIDE MCP Server",
	role: "project",
	source: "https://github.com/aidemd-mcp/aidemd-mcp",
	description: "Serves AIDE's tools.",
	consumes: ["brain-md#provides/brain-tools"],
	provides: [],
	...overrides,
});

const makePublishes = (overrides: Record<string, unknown> = {}) => ({
	key: "contract",
	description: "The schemas of the system specification graph.",
	location: "npm:@aidemd-mcp/system-specification-graph-contract",
	...overrides,
});

describe("consumer", () => {
	it.each([
		["required fields only", {}],
		["empty consumes", { consumes: [] }],
		["enqueues and dequeues", { enqueues: ["audits/rabbitmq#provides/audit-website"], dequeues: ["audits/rabbitmq#provides/score-leads"] }],
		["publishes and installs", { publishes: [makePublishes()], installs: ["aidemd-mcp#publishes/contract"] }],
		["empty publishes and installs", { publishes: [], installs: [] }],
	])("accepts %s", (_name, overrides) => {
		expect(consumer.safeParse(makeConsumer(overrides)).success).toBe(true);
	});

	it.each([
		["a missing consumes", { consumes: undefined }],
		["a duplicate consumes value", { consumes: ["a#provides/b", "a#provides/b"] }],
		["a duplicate enqueues value", { enqueues: ["a#provides/b", "a#provides/b"] }],
		["a channel in provides", { provides: [{ key: "c", type: "channel", description: "d", kind: ["poll"], auth: ["none"], schema: "https://example.com/s.json" }] }],
		["a non-port reference in dequeues", { dequeues: ["audits/rabbitmq"] }],
		["a duplicate publishes key", { publishes: [makePublishes(), makePublishes()] }],
		["a duplicate installs value", { installs: ["a#publishes/b", "a#publishes/b"] }],
		["an installs value that points at provides", { installs: ["a#provides/b"] }],
	])("refuses %s", (_name, overrides) => {
		expect(consumer.safeParse(makeConsumer(overrides)).success).toBe(false);
	});
});
