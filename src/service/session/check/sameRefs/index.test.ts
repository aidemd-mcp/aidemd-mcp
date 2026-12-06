import { describe, it, expect } from "vitest";
import sameRefs from "./index.js";

describe("sameRefs", () => {
	it("is true for the same refs in any order", () => {
		expect(
			sameRefs({
				a: [{ sessionId: "x" }, { claudeSessionId: "y" }],
				b: [{ claudeSessionId: "y" }, { sessionId: "x" }],
			}),
		).toBe(true);
	});

	it("is true for two empty lists", () => {
		expect(sameRefs({ a: [], b: [] })).toBe(true);
	});

	it("is false when a ref differs", () => {
		expect(sameRefs({ a: [{ sessionId: "x" }], b: [{ sessionId: "z" }] })).toBe(false);
	});

	it("is false when one list has an extra ref", () => {
		expect(sameRefs({ a: [{ sessionId: "x" }], b: [{ sessionId: "x" }, { sessionId: "z" }] })).toBe(false);
	});

	it("does not confuse a log id with a Claude id of the same text", () => {
		expect(sameRefs({ a: [{ sessionId: "x" }], b: [{ claudeSessionId: "x" }] })).toBe(false);
	});
});
