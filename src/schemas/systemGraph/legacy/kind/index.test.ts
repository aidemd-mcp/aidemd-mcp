import { describe, it, expect } from "vitest";
import kindSchema from "./index.js";

const KINDS = ["http", "websocket", "grpc", "queue", "database", "files", "cli", "mcp", "other"];

describe("kindSchema", () => {
	it("lists exactly the decided kinds in order", () => {
		expect(kindSchema.options).toEqual(KINDS);
	});

	it.each(KINDS)("accepts %s", (value) => {
		expect(kindSchema.safeParse(value).success).toBe(true);
	});

	it.each(["HTTP", "web-socket", "rest", ""])("rejects %j", (value) => {
		expect(kindSchema.safeParse(value).success).toBe(false);
	});
});
