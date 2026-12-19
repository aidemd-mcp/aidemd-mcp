import * as z from "zod";
import { describe, it, expect } from "vitest";
import system from "./index.js";

const makeSystemFrontmatter = (overrides: Record<string, unknown> = {}) => ({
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

	it.each([
		["scope", { scope: "." }],
		["approval", { approval: "approved" }],
		["outcomes", { outcomes: { desired: [] } }],
		["version", { version: "1.0.0" }],
		["alignment", { alignment: "aligned" }],
		["a missing key", { key: undefined }],
		["a missing name", { name: undefined }],
		["a missing description", { description: undefined }],
		["a missing intent", { intent: undefined }],
		["a non-kebab key", { key: "Audits System" }],
		["a blank name", { name: "  " }],
	])("refuses %s", (_name, overrides) => {
		expect(system.safeParse(makeSystemFrontmatter(overrides)).success).toBe(false);
	});

	it("emits the four properties, all required, closed to others", () => {
		const emitted = z.toJSONSchema(system) as {
			properties: Record<string, unknown>;
			required: string[];
			additionalProperties: boolean;
		};
		expect(Object.keys(emitted.properties)).toEqual(["key", "name", "description", "intent"]);
		expect([...emitted.required].sort()).toEqual(["description", "intent", "key", "name"]);
		expect(emitted.additionalProperties).toBe(false);
	});
});
