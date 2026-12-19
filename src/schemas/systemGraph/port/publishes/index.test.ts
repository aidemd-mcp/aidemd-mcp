import { describe, it, expect } from "vitest";
import publishesPort from "./index.js";

const makePublishesPort = (overrides: Record<string, unknown> = {}) => ({
	key: "system-specification-graph-contract",
	node: "aidemd-mcp",
	description: "The schemas of the system specification graph.",
	location: "npm:@aidemd-mcp/system-specification-graph-contract",
	docs: "https://example.com/docs",
	...overrides,
});

describe("publishesPort", () => {
	it.each([
		["a full item plus node", {}],
		["an item without docs", { docs: undefined }],
	])("accepts %s", (_name, overrides) => {
		expect(publishesPort.safeParse(makePublishesPort(overrides)).success).toBe(true);
	});

	it.each([
		["a missing node", { node: undefined }],
		["a node that is not a key path", { node: "Bridge" }],
		["a missing key", { key: undefined }],
		["a missing description", { description: undefined }],
		["a missing location", { location: undefined }],
		["a location with a version", { location: "npm:zod@4.6.7" }],
		["a type field", { type: "surface" }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(publishesPort.safeParse(makePublishesPort(overrides)).success).toBe(false);
	});
});
