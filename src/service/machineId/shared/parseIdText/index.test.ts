import { describe, it, expect } from "vitest";
import parseIdText from "./index.js";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const UPPER = ID.toUpperCase();

describe("parseIdText", () => {
	it.each([
		["a lowercase UUID", ID, ID],
		["an uppercase UUID", UPPER, UPPER],
		["a UUID followed by a line feed", `${ID}\n`, ID],
		["a UUID followed by a carriage return and line feed", `${ID}\r\n`, ID],
	])("returns the id for %s", (_name, text, expected) => {
		expect(parseIdText({ text })).toBe(expected);
	});

	it.each([
		["the empty string", ""],
		["whitespace only", "  \n"],
		["a leading space", ` ${ID}`],
		["two trailing line endings", `${ID}\n\n`],
		["two UUIDs on two lines", `${ID}\n${ID}`],
		["a UUID followed by other text", `${ID} extra`],
		["a 32-digit hex string without dashes", ID.replaceAll("-", "")],
		["a BOM before the UUID", `\uFEFF${ID}`],
	])("returns null for %s", (_name, text) => {
		expect(parseIdText({ text })).toBeNull();
	});
});
