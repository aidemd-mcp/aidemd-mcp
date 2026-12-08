import { describe, expect, it } from "vitest";
import parseListing from "./index.js";

describe("parseListing", () => {
	it("returns the package's version", () => {
		const stdout = JSON.stringify({ dependencies: { "@aidemd-mcp/aidemd-mcp": { version: "0.27.0" } } });
		expect(parseListing(stdout)).toEqual({ data: "0.27.0" });
	});

	it.each([["an empty listing", "{}"], ["other packages only", JSON.stringify({ dependencies: { left: { version: "1.0.0" } } })]])(
		"is not-installed for %s",
		(_label, stdout) => {
			expect(parseListing(stdout).error?.code).toBe("not-installed");
		},
	);

	it.each([["text that is not JSON", "npm ERR!"], ["a numeric version", JSON.stringify({ dependencies: { "@aidemd-mcp/aidemd-mcp": { version: 1 } } })], ["an entry with no version", JSON.stringify({ dependencies: { "@aidemd-mcp/aidemd-mcp": {} } })]])(
		"is unreadable for %s",
		(_label, stdout) => {
			expect(parseListing(stdout).error?.code).toBe("unreadable");
		},
	);
});
