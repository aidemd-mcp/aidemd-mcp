import { describe, it, expect } from "vitest";
import textSchema from "./index.js";

describe("textSchema", () => {
	it("accepts a value and returns it untouched", () => {
		expect(textSchema.parse("x")).toBe("x");
		expect(textSchema.parse("  padded  ")).toBe("  padded  ");
	});

	it.each(["", "   ", "\n"])("rejects %j with the empty message", (value) => {
		const result = textSchema.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe("must not be empty");
	});
});
