import { describe, expect, it } from "vitest";
import readClaudePid from "./index.js";

describe("readClaudePid", () => {
	it("reads a positive integer in digits", () => {
		expect(readClaudePid({ env: { CLAUDE_PID: "31456" } })).toBe(31456);
	});

	it("is null when CLAUDE_PID is absent", () => {
		expect(readClaudePid({ env: {} })).toBeNull();
	});

	it.each([
		["empty", ""],
		["zero", "0"],
		["negative", "-1"],
		["with a letter", "12a"],
		["with a space", " 12"],
		["fractional", "1.5"],
		["an unsafe integer", "9007199254740993"],
	])("is null when CLAUDE_PID is %s", (_label, value) => {
		expect(readClaudePid({ env: { CLAUDE_PID: value } })).toBeNull();
	});
});
