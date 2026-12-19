import { describe, it, expect } from "vitest";
import surfaceReferenceSchema from "./index.js";

const MESSAGE = "must be a component path and a surface name, such as aidemd-supervisor/api/surface/supervisor-api";

describe("surfaceReferenceSchema", () => {
	it.each([
		"aidemd-mcp/surface/session-records",
		"aidemd-supervisor/api/surface/supervisor-api",
		"a/b/c/surface/x",
		"surface/surface/x",
		"component/aidemd-mcp/surface/x",
	])("accepts %s", (value) => {
		const result = surfaceReferenceSchema.safeParse(value);
		expect(result.success).toBe(true);
		expect(result.data).toBe(value);
	});

	it.each([
		"aidemd-mcp/session-records",
		"surface/x",
		"aidemd-mcp/surface/",
		"/aidemd-mcp/surface/x",
		"aidemd-mcp/surface/x/y",
		"Aidemd/surface/x",
	])("rejects %j with the reference message", (value) => {
		const result = surfaceReferenceSchema.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});
});
