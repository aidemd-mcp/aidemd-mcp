import { describe, expect, it } from "vitest";
import formatOlderNote from "./index.js";

describe("formatOlderNote", () => {
	it("names both versions and the stop-then-start switch when the running one is older", () => {
		expect(formatOlderNote({ running: "0.26.0", installed: "0.27.0" })).toBe(
			"It runs version 0.26.0, older than this install (0.27.0). Run aidemd-mcp observer stop, then aidemd-mcp observer start to switch to 0.27.0.",
		);
	});

	it.each([
		["the same version", "0.27.0", "0.27.0"],
		["a newer version", "0.28.0", "0.27.0"],
		["an unknown version", "unknown", "0.27.0"],
	])("is null for %s", (_label, running, installed) => {
		expect(formatOlderNote({ running, installed })).toBeNull();
	});
});
