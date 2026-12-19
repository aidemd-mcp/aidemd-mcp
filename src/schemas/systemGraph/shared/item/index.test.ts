import * as z from "zod";
import { describe, it, expect } from "vitest";
import item from "./index.js";

describe("item", () => {
	it("accepts an object with a key", () => {
		expect(item.safeParse({ key: "audit-website" }).success).toBe(true);
	});

	it.each([[{}], [{ key: "Audit" }], [{ key: "a_b" }], [{ key: 1 }], [{ key: "a", extra: true }]])(
		"refuses %j",
		(value) => {
			expect(item.safeParse(value).success).toBe(false);
		},
	);

	it("carries no id, so extending it leaves nothing to inherit", () => {
		expect(z.toJSONSchema(item)).not.toHaveProperty("id");
		expect(item.meta()).toBeUndefined();
	});
});
