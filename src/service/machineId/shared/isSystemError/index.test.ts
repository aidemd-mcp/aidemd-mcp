import { describe, it, expect } from "vitest";
import isSystemError from "./index.js";

describe("isSystemError", () => {
	it("is true for an Error whose code is a string", () => {
		const error = Object.assign(new Error("denied"), { code: "EACCES" });
		expect(isSystemError(error)).toBe(true);
	});

	it.each([
		["a plain Error", new Error("bug")],
		["an Error with a numeric code", Object.assign(new Error("x"), { code: 5 })],
		["a string", "EACCES"],
		["null", null],
		["undefined", undefined],
		["an object with a code that is not an Error", { code: "EACCES" }],
	])("is false for %s", (_name, value) => {
		expect(isSystemError(value)).toBe(false);
	});
});
