import { describe, expect, it } from "vitest";
import judgeBody from "./index.js";

const FILE = ".aide/system.aide";

describe("judgeBody", () => {
	it("reads each Strategy line as one sequence, list markers removed", () => {
		const body = "\n## Strategy\n\n- one calls two\n* two calls three\nthree answers\n\n";
		const result = judgeBody({ file: FILE, body });
		expect(result.faults).toEqual([]);
		expect(result.interactionSequences).toEqual(["one calls two", "two calls three", "three answers"]);
	});

	it("keeps everything after the marker as written", () => {
		const result = judgeBody({ file: FILE, body: "## Strategy\n- a - b *c*\n" });
		expect(result.interactionSequences).toEqual(["a - b *c*"]);
	});

	it("reads CRLF bodies", () => {
		const result = judgeBody({ file: FILE, body: "## Strategy\r\n- one\r\n- two\r\n" });
		expect(result.faults).toEqual([]);
		expect(result.interactionSequences).toEqual(["one", "two"]);
	});

	it.each([
		["an empty body", ""],
		["a body of other sections only", "## Notes\n\nhello\n"],
	])("gives missing-strategy for %s", (_name, body) => {
		const result = judgeBody({ file: FILE, body });
		expect(result.faults).toContainEqual({
			file: FILE,
			rule: "missing-strategy",
			message: "The system file has no ## Strategy section.",
		});
		expect(result.interactionSequences).toEqual([]);
	});

	it("gives missing-strategy for an empty Strategy", () => {
		const result = judgeBody({ file: FILE, body: "## Strategy\n\n  \n" });
		expect(result.faults).toEqual([
			{ file: FILE, rule: "missing-strategy", message: "The system file's ## Strategy holds no interaction sequences." },
		]);
	});

	it("gives extra-section for a named section", () => {
		const result = judgeBody({ file: FILE, body: "## Strategy\n- a\n\n## References\n\nx\n" });
		expect(result.faults).toEqual([
			{
				file: FILE,
				rule: "extra-section",
				message: "The system file's body is a ## Strategy and nothing else; it also holds ## References.",
			},
		]);
		expect(result.interactionSequences).toEqual(["a"]);
	});

	it("gives extra-section for text before Strategy", () => {
		const result = judgeBody({ file: FILE, body: "Some intro.\n\n## Strategy\n- a\n" });
		expect(result.faults).toEqual([
			{
				file: FILE,
				rule: "extra-section",
				message: "The system file's body is a ## Strategy and nothing else; it holds text before ## Strategy.",
			},
		]);
	});

	it("judges no size limits", () => {
		const long = Array.from({ length: 300 }, (_, i) => `- ${"word ".repeat(100)}${i}`).join("\n");
		expect(judgeBody({ file: FILE, body: `## Strategy\n${long}\n` }).faults).toEqual([]);
	});
});
