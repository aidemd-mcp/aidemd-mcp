import { describe, it, expect } from "vitest";
import parseStat from "./index.js";

describe("parseStat", () => {
	it("returns the field after the state", () => {
		expect(parseStat({ stat: "1234 (node) S 567 1234 1234 0 -1 4194560" })).toBe(567);
	});

	it("reads past a command name holding spaces and parentheses", () => {
		expect(parseStat({ stat: "42 (my (odd) name) R 9 42 42 0 -1" })).toBe(9);
	});

	it("returns null without a closing parenthesis or a parent field", () => {
		expect(parseStat({ stat: "no command name" })).toBeNull();
		expect(parseStat({ stat: "1 (init) S" })).toBeNull();
		expect(parseStat({ stat: "1 (init) S x" })).toBeNull();
	});
});
