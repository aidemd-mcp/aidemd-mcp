import * as z from "zod";
import { describe, it, expect } from "vitest";
import project from "./index.js";

const make = (overrides: Record<string, unknown> = {}) => ({
	name: "A Component",
	type: "project",
	source: "https://github.com/aidemd-mcp/aidemd-mcp",
	description: "Does a thing.",
	consumes: [],
	provides: [],
	...overrides,
});

describe("project", () => {
	it("accepts its own type", () => {
		expect(project.safeParse(make()).success).toBe(true);
	});

	it.each([["queue"], ["project"], ["subcomponent"]].filter(([type]) => type !== "project"))("refuses type %s", (type) => {
		expect(project.safeParse(make({ type })).success).toBe(false);
	});

	it("carries its id", () => {
		expect(z.globalRegistry.get(project)?.id).toBe("Project");
	});
});
