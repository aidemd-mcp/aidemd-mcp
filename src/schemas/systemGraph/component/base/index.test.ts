import { describe, it, expect } from "vitest";
import componentBase from "./index.js";

const makeBase = (overrides: Record<string, unknown> = {}) => ({
	name: "Worker API",
	type: "subcomponent",
	source: "https://github.com/aidemd-mcp/aidemd-mcp",
	description: "Takes job requests.",
	provides: [{ key: "enqueue-jobs", type: "surface", description: "Takes job requests.", kind: ["http"], auth: ["api-key"] }],
	...overrides,
});

describe("componentBase", () => {
	it.each([
		["a subcomponent", {}],
		["each type value", { type: "queue" }],
		["empty provides", { provides: [] }],
		["no source", { source: undefined }],
	])("accepts %s", (_name, overrides) => {
		expect(componentBase.safeParse(makeBase(overrides)).success).toBe(true);
	});

	it.each([
		["a key field", { key: "worker-api" }],
		["a missing name", { name: undefined }],
		["an unknown type", { type: "library" }],
		["an empty source", { source: "" }],
		["a missing description", { description: undefined }],
		["a missing provides", { provides: undefined }],
		["consumes", { consumes: [] }],
	])("refuses %s", (_name, overrides) => {
		expect(componentBase.safeParse(makeBase(overrides)).success).toBe(false);
	});
});
