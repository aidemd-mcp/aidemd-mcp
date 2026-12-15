import { describe, it, expect } from "vitest";
import { parse } from "yaml";
import unquoteScalar from "./index.js";

describe("unquoteScalar", () => {
	it.each([
		['"The aidemd system: AIDE runs sessions in one place."', "The aidemd system: AIDE runs sessions in one place."],
		["'It''s settled: yes'", "It's settled: yes"],
		['"Tab\\there \\"quoted\\" back\\\\slash é"', 'Tab\there "quoted" back\\slash é'],
		['"line one\n  line two"', "line one line two"],
		["'line one\n  line two'", "line one line two"],
		['"closed" # trailing comment\nscope: x', "closed"],
		['"Serves machine connections" \nscope: src', "Serves machine connections"],
		['""', ""],
		['"Cut off by the head: still read', "Cut off by the head: still read"],
		['"Cut at an escape \\', "Cut at an escape \\"],
	])("reads %j as %j", (input, expected) => {
		expect(unquoteScalar(input)).toBe(expected);
	});

	it.each([
		'"The aidemd system: AIDE runs sessions in one place."',
		"'It''s settled: yes'",
		'"Tab\\there \\"quoted\\" back\\\\slash é"',
		'"line one\n  line two"',
		"'line one\n  line two'",
		'"a\\u00e9\\x41 end"',
		'""',
		"''",
	])("agrees with the yaml package's parse of %j", (closedScalar) => {
		expect(unquoteScalar(closedScalar)).toBe(parse(closedScalar));
	});

	it("never throws on an escape YAML refuses", () => {
		expect(unquoteScalar('"bad \\q escape"')).toBe("bad \\q escape");
	});
});
