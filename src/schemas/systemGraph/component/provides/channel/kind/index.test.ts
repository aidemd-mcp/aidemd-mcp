import { describe, it, expect } from "vitest";
import channelKind from "./index.js";

const KINDS = ["poll", "listen"];

describe("channelKind", () => {
	it("lists exactly the decided channel kinds in order", () => {
		expect(channelKind.options).toEqual(KINDS);
	});

	it.each(KINDS)("accepts %s", (value) => {
		expect(channelKind.safeParse(value).success).toBe(true);
	});

	it.each(["http", "mcp", "queue", "Poll", ""])("refuses %j", (value) => {
		expect(channelKind.safeParse(value).success).toBe(false);
	});
});
