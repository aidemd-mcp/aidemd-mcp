import * as z from "zod";
import { describe, it, expect } from "vitest";
import system from "./index.js";

const makeSystemFrontmatter = (overrides: Record<string, unknown> = {}) => ({
	scope: ".",
	approval: "approved",
	key: "audits",
	name: "Audits",
	description: "Audits the websites of local service businesses and scores them as leads.",
	intent: "A user requests an audit of a business's website and gets back its findings and a lead score.",
	...overrides,
});

describe("system", () => {
	it("accepts the audits system.aide from the doc", () => {
		expect(system.safeParse(makeSystemFrontmatter()).success).toBe(true);
	});

	it("accepts approval proposed", () => {
		expect(system.safeParse(makeSystemFrontmatter({ approval: "proposed" })).success).toBe(true);
	});

	it.each([
		["outcomes", { outcomes: { desired: [] } }],
		["version", { version: "1.0.0" }],
		["alignment", { alignment: "aligned" }],
		["a missing scope", { scope: undefined }],
		["a missing approval", { approval: undefined }],
		["a missing key", { key: undefined }],
		["a missing name", { name: undefined }],
		["a missing description", { description: undefined }],
		["a missing intent", { intent: undefined }],
		["a non-kebab key", { key: "Audits System" }],
		['approval "draft"', { approval: "draft" }],
		["a blank name", { name: "  " }],
	])("refuses %s", (_name, overrides) => {
		expect(system.safeParse(makeSystemFrontmatter(overrides)).success).toBe(false);
	});

	it("emits the six properties, all required, closed to others", () => {
		const emitted = z.toJSONSchema(system) as {
			properties: Record<string, unknown>;
			required: string[];
			additionalProperties: boolean;
		};
		expect(Object.keys(emitted.properties)).toEqual(["scope", "approval", "key", "name", "description", "intent"]);
		expect([...emitted.required].sort()).toEqual(["approval", "description", "intent", "key", "name", "scope"]);
		expect(emitted.additionalProperties).toBe(false);
	});
});
