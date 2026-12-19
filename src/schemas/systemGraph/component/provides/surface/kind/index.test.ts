import { describe, it, expect } from "vitest";
import surfaceKind from "./index.js";

const KINDS = ["http", "websocket", "grpc", "files", "cli", "mcp", "other"];

describe("surfaceKind", () => {
	it("lists exactly the decided surface kinds in order", () => {
		expect(surfaceKind.options).toEqual(KINDS);
	});

	it.each(KINDS)("accepts %s", (value) => {
		expect(surfaceKind.safeParse(value).success).toBe(true);
	});

	it.each(["poll", "listen", "queue", "database", "HTTP", ""])("refuses %j", (value) => {
		expect(surfaceKind.safeParse(value).success).toBe(false);
	});
});
