import { describe, expect, it } from "vitest";
import parseArgs from "./index.js";

describe("parseArgs", () => {
	it.each(["start", "stop", "scan"] as const)("takes %s as the action and keeps the rest", (word) => {
		expect(parseArgs([word, "--port", "5"])).toEqual({ kind: word, rest: ["--port", "5"] });
	});

	it("keeps an empty rest", () => {
		expect(parseArgs(["scan"])).toEqual({ kind: "scan", rest: [] });
	});

	it.each([[[]], [["--help"]], [["view"]], [["upgrade"]], [["restart"]], [["--port", "5", "start"]]])(
		"answers usage for %j",
		(args) => {
			expect(parseArgs(args)).toEqual({ kind: "usage" });
		},
	);
});
