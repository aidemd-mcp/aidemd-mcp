import { describe, it, expect } from "vitest";
import text from "./index.js";

describe("text", () => {
	it("accepts a value and returns it untouched", () => {
		expect(text.parse("x")).toBe("x");
		expect(text.parse("  padded  ")).toBe("  padded  ");
	});

	it.each(["", "   ", "\n"])("rejects %j with the empty message", (value) => {
		const result = text.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe("must not be empty");
	});
});
