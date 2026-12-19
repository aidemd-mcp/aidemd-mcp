import { describe, it, expect } from "vitest";
import * as z from "zod";
import publishesItem from "./index.js";

const makeItem = (overrides: Record<string, unknown> = {}) => ({
	key: "system-specification-graph-contract",
	description: "The schemas of the system specification graph.",
	location: "npm:@aidemd-mcp/system-specification-graph-contract",
	docs: "https://example.com/docs",
	...overrides,
});

describe("publishesItem", () => {
	it.each([
		["a full item", {}],
		["an item without docs", { docs: undefined }],
	])("accepts %s", (_name, overrides) => {
		expect(publishesItem.safeParse(makeItem(overrides)).success).toBe(true);
	});

	it.each([
		["a missing key", { key: undefined }],
		["a missing description", { description: undefined }],
		["a missing location", { location: undefined }],
		["a type field", { type: "surface" }],
		["a location with a version", { location: "npm:zod@4.6.7" }],
		["a non-kebab key", { key: "Contract" }],
		["a docs value that is not a link", { docs: "docs" }],
		["an unknown field", { extra: true }],
	])("refuses %s", (_name, overrides) => {
		expect(publishesItem.safeParse(makeItem(overrides)).success).toBe(false);
	});

	it("emits as the PublishesItem definition with the fields in order", () => {
		const emitted = z.toJSONSchema(z.object({ a: publishesItem })) as unknown as {
			$defs: Record<string, { description: string; properties: Record<string, unknown>; required: string[]; additionalProperties: boolean }>;
		};
		const def = emitted.$defs.PublishesItem!;
		expect(def.description).toBe("A package a component publishes for other components' code to include.");
		expect(Object.keys(def.properties)).toEqual(["key", "description", "location", "docs"]);
		expect(def.required).toEqual(["key", "description", "location"]);
		expect(def.additionalProperties).toBe(false);
	});
});
