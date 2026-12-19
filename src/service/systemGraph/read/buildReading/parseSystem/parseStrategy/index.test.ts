import { describe, expect, it } from "vitest";
import parseStrategy from "./index.js";

const file = ".aide/system.aide";

describe("parseStrategy", () => {
	it("reads each bullet as one sequence, markers removed", () => {
		const result = parseStrategy({ file, body: "\n## Strategy\n\n- one calls two\n* two calls three\n- three answers\n\n" });
		expect(result.issues).toEqual([]);
		expect(result.strategy).toEqual(["one calls two", "two calls three", "three answers"]);
	});

	it("keeps everything after the marker as written", () => {
		const result = parseStrategy({ file, body: "## Strategy\n- a - b *c*\n" });
		expect(result.strategy).toEqual(["a - b *c*"]);
	});

	it("joins a bullet wrapped over two lines into one sequence, separated by a newline", () => {
		const result = parseStrategy({ file, body: "## Strategy\n- one calls two\n  and waits\n- two answers\n" });
		expect(result.issues).toEqual([]);
		expect(result.strategy).toEqual(["one calls two\n  and waits", "two answers"]);
	});

	it("joins a line with no marker to the bullet above it", () => {
		const result = parseStrategy({ file, body: "## Strategy\n- one\nstill one\n" });
		expect(result.strategy).toEqual(["one\nstill one"]);
	});

	it("keeps a nested bullet inside the sequence above it", () => {
		const result = parseStrategy({ file, body: "## Strategy\n- one calls\n  - two\n  - three\n- four\n" });
		expect(result.strategy).toEqual(["one calls\n  - two\n  - three", "four"]);
	});

	it("opens a sequence for text with no bullet above it", () => {
		const result = parseStrategy({ file, body: "## Strategy\nplain start\n- next\n" });
		expect(result.strategy).toEqual(["plain start", "next"]);
	});

	it("skips blank lines between and inside bullets", () => {
		const result = parseStrategy({ file, body: "## Strategy\n- one\n\n  more\n\n- two\n" });
		expect(result.strategy).toEqual(["one\n  more", "two"]);
	});

	it("reads CRLF bodies", () => {
		const result = parseStrategy({ file, body: "## Strategy\r\n- one\r\n  wrapped\r\n- two\r\n" });
		expect(result.issues).toEqual([]);
		expect(result.strategy).toEqual(["one\n  wrapped", "two"]);
	});

	it.each([
		["an empty body", ""],
		["a body of other sections only", "## Notes\n\nhello\n"],
	])("gives missing-strategy for %s", (_name, body) => {
		const result = parseStrategy({ file, body });
		expect(result.issues).toContainEqual({
			kind: "broken-rule",
			rule: "missing-strategy",
			file,
			message: "The system file has no ## Strategy section.",
		});
		expect(result.strategy).toEqual([]);
	});

	it("gives missing-strategy for an empty Strategy", () => {
		const result = parseStrategy({ file, body: "## Strategy\n\n  \n" });
		expect(result.issues).toEqual([
			{
				kind: "broken-rule",
				rule: "missing-strategy",
				file,
				message: "The system file's ## Strategy holds no interaction sequences.",
			},
		]);
	});

	it("gives extra-section for a named section", () => {
		const result = parseStrategy({ file, body: "## Strategy\n- a\n\n## References\n\nx\n" });
		expect(result.issues).toEqual([
			{
				kind: "broken-rule",
				rule: "extra-section",
				file,
				message: "The system file's body is a ## Strategy and nothing else; it also holds ## References.",
			},
		]);
		expect(result.strategy).toEqual(["a"]);
	});

	it("gives extra-section for text before Strategy", () => {
		const result = parseStrategy({ file, body: "Some intro.\n\n## Strategy\n- a\n" });
		expect(result.issues).toEqual([
			{
				kind: "broken-rule",
				rule: "extra-section",
				file,
				message: "The system file's body is a ## Strategy and nothing else; it holds text before ## Strategy.",
			},
		]);
	});

	it("judges no size limits", () => {
		const long = Array.from({ length: 300 }, (_, i) => `- ${"word ".repeat(100)}${i}`).join("\n");
		expect(parseStrategy({ file, body: `## Strategy\n${long}\n` }).issues).toEqual([]);
	});
});
