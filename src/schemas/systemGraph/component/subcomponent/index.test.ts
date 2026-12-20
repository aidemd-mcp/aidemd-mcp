import * as z from "zod";
import { describe, it, expect } from "vitest";
import subcomponent from "./index.js";

const make = (overrides: Record<string, unknown> = {}) => ({
	name: "A Component",
	role: "subcomponent",
	source: "https://github.com/aidemd-mcp/aidemd-mcp",
	description: "Does a thing.",
	consumes: [],
	provides: [],
	...overrides,
});

describe("subcomponent", () => {
	it("accepts its own role", () => {
		expect(subcomponent.safeParse(make()).success).toBe(true);
	});

	it.each([["queue"], ["project"], ["subcomponent"]].filter(([role]) => role !== "subcomponent"))("refuses role %s", (role) => {
		expect(subcomponent.safeParse(make({ role })).success).toBe(false);
	});

	it("carries its id", () => {
		expect(z.globalRegistry.get(subcomponent)?.id).toBe("Subcomponent");
	});
});
