import { describe, it, expect } from "vitest";
import parsePairs from "./index.js";

describe("parsePairs", () => {
	it("parses pid and parent pid lines, padded or CRLF-terminated", () => {
		const table = parsePairs({ text: "  100   4\r\n200 100\n\n300 200  \n" });

		expect([...table!]).toEqual([[100, 4], [200, 100], [300, 200]]);
	});

	it("skips lines that are not two integers and keeps the rest", () => {
		const table = parsePairs({ text: "WARNING: noise\n100 4\n-1 5\n7 x\n" });

		expect([...table!]).toEqual([[100, 4]]);
	});

	it("returns null when no line parses", () => {
		expect(parsePairs({ text: "garbage\nmore garbage" })).toBeNull();
		expect(parsePairs({ text: "" })).toBeNull();
	});
});
