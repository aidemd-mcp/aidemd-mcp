import * as z from "zod";
import { describe, it, expect } from "vitest";
import auth from "./index.js";

type Emitted = { $defs: { Auth: { anyOf: Record<string, unknown>[] } } };

describe("auth", () => {
	it.each([[["none"]], [["api-key", "bearer"]], [["iam"]], [["other"]]])("accepts %j", (value) => {
		expect(auth.safeParse(value).success).toBe(true);
	});

	it.each([[[]], [["none", "basic"]], [["none", "none"]], [["basic", "basic"]], [["password"]], [["Bearer"]]])(
		"refuses %j",
		(value) => {
			expect(auth.safeParse(value).success).toBe(false);
		},
	);

	it("emits an Auth definition that is an anyOf of the none branch and the list-of-strings branch", () => {
		const emitted = z.toJSONSchema(z.strictObject({ auth })) as unknown as Emitted;
		const [none, set] = emitted.$defs.Auth.anyOf;
		expect(none).toMatchObject({ type: "array", minItems: 1, maxItems: 1, uniqueItems: true, items: { type: "string", const: "none" } });
		expect(set).toMatchObject({ type: "array", uniqueItems: true, minItems: 1 });
		const values = (set as { items: { enum: string[] } }).items.enum;
		expect(values).not.toContain("none");
		expect(values).toContain("iam");
		expect(emitted.$defs.Auth.anyOf).toHaveLength(2);
	});

	it("carries its description", () => {
		const emitted = z.toJSONSchema(z.strictObject({ auth })) as unknown as {
			$defs: { Auth: { description: string } };
		};
		expect(emitted.$defs.Auth.description).toBe(
			"How a caller proves itself: none alone, or one or more methods from the list.",
		);
	});
});
