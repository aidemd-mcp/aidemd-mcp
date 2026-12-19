import * as z from "zod";
import { describe, it, expect } from "vitest";
import item from "../item/index.js";
import list from "./index.js";

const makeStrings = (overrides: { min?: number; max?: number } = {}) => list({ item: z.string(), ...overrides });
const makeObjects = (overrides: { min?: number; max?: number } = {}) => list({ item, ...overrides });

describe("list of strings", () => {
	it.each([[[]], [["a"]], [["a", "b", "c"]]])("accepts %j", (value) => {
		expect(makeStrings().safeParse(value).success).toBe(true);
	});

	it("refuses a duplicate with one issue at the index of the second occurrence", () => {
		const result = makeStrings().safeParse(["a", "b", "a"]);
		expect(result.success).toBe(false);
		expect(result.error?.issues).toHaveLength(1);
		expect(result.error?.issues[0]).toMatchObject({ message: "a appears more than once", path: [2] });
	});

	it("gives each duplicate its own issue", () => {
		const result = makeStrings().safeParse(["a", "b", "a", "b", "a"]);
		expect(result.error?.issues.map((issue) => [issue.message, issue.path])).toEqual([
			["a appears more than once", [2]],
			["b appears more than once", [3]],
			["a appears more than once", [4]],
		]);
	});

	it("honours min", () => {
		expect(makeStrings({ min: 1 }).safeParse([]).success).toBe(false);
		expect(makeStrings({ min: 1 }).safeParse(["a"]).success).toBe(true);
		expect(makeStrings().safeParse([]).success).toBe(true);
	});

	it("honours max", () => {
		const capped = makeStrings({ max: 1 });
		expect(capped.safeParse(["a", "b"]).success).toBe(false);
		expect(capped.safeParse(["a"]).success).toBe(true);
		expect(capped.safeParse([]).success).toBe(true);
	});

	it("emits maxItems when max is given and none when not", () => {
		expect(z.toJSONSchema(makeStrings({ max: 2 }))).toMatchObject({ maxItems: 2, uniqueItems: true });
		expect(z.toJSONSchema(makeStrings())).not.toHaveProperty("maxItems");
	});

	it("refuses an item the item schema refuses", () => {
		expect(list({ item: z.enum(["a", "b"]) }).safeParse(["a", "c"]).success).toBe(false);
	});

	it("emits an array marked uniqueItems", () => {
		const emitted = z.toJSONSchema(makeStrings());
		expect(emitted).toMatchObject({ type: "array", uniqueItems: true });
	});

	it("emits minItems when min is given", () => {
		expect(z.toJSONSchema(makeStrings({ min: 1 }))).toMatchObject({ minItems: 1, uniqueItems: true });
	});
});

describe("list of objects", () => {
	it.each([[[]], [[{ key: "a" }]], [[{ key: "a" }, { key: "b" }]]])("accepts %j", (value) => {
		expect(makeObjects().safeParse(value).success).toBe(true);
	});

	it("refuses a duplicate key with one issue at [index, key]", () => {
		const result = makeObjects().safeParse([{ key: "a" }, { key: "b" }, { key: "a" }]);
		expect(result.success).toBe(false);
		expect(result.error?.issues).toHaveLength(1);
		expect(result.error?.issues[0]).toMatchObject({ message: "key a appears more than once", path: [2, "key"] });
	});

	it("gives each duplicate its own issue", () => {
		const result = makeObjects().safeParse([{ key: "a" }, { key: "a" }, { key: "a" }]);
		expect(result.error?.issues.map((issue) => issue.path)).toEqual([
			[1, "key"],
			[2, "key"],
		]);
	});

	it.each([[[{}]], [[{ key: "Not Kebab" }]], [[{ key: "a_b" }]]])("refuses an item %j", (value) => {
		expect(makeObjects().safeParse(value).success).toBe(false);
	});

	it("honours min", () => {
		expect(makeObjects({ min: 1 }).safeParse([]).success).toBe(false);
		expect(makeObjects({ min: 1 }).safeParse([{ key: "a" }]).success).toBe(true);
	});

	it("honours max", () => {
		const capped = makeObjects({ max: 1 });
		expect(capped.safeParse([{ key: "a" }, { key: "b" }]).success).toBe(false);
		expect(capped.safeParse([{ key: "a" }]).success).toBe(true);
		expect(capped.safeParse([]).success).toBe(true);
	});

	it("emits maxItems when max is given and none when not", () => {
		expect(z.toJSONSchema(makeObjects({ max: 2 }))).toMatchObject({ maxItems: 2 });
		expect(z.toJSONSchema(makeObjects())).not.toHaveProperty("maxItems");
	});

	it("works with an item that extends the base item", () => {
		const extended = item.extend({ name: z.string() });
		expect(list({ item: extended }).safeParse([{ key: "a", name: "A" }]).success).toBe(true);
		expect(list({ item: extended }).safeParse([{ key: "a" }]).success).toBe(false);
	});

	it("emits an array marked x-aide-key with closed, patterned items", () => {
		const emitted = z.toJSONSchema(makeObjects()) as unknown as {
			type: string;
			"x-aide-key": string;
			items: { additionalProperties: boolean; required: string[]; properties: { key: { pattern: string } } };
		};
		expect(emitted.type).toBe("array");
		expect(emitted["x-aide-key"]).toBe("key");
		expect(emitted.items.additionalProperties).toBe(false);
		expect(emitted.items.required).toEqual(["key"]);
		expect(emitted.items.properties.key.pattern).toBe("^[a-z0-9]+(?:-[a-z0-9]+)*$");
	});
});

describe("list marks", () => {
	it("a list of strings emits uniqueItems and no x-aide-key", () => {
		const emitted = z.toJSONSchema(makeStrings());
		expect(emitted).toMatchObject({ uniqueItems: true });
		expect(emitted).not.toHaveProperty("x-aide-key");
	});

	it("a list of objects emits x-aide-key and no uniqueItems", () => {
		const emitted = z.toJSONSchema(makeObjects());
		expect(emitted).toMatchObject({ "x-aide-key": "key" });
		expect(emitted).not.toHaveProperty("uniqueItems");
	});

	it("an empty list of objects still emits the object mark, so the mark never depends on data", () => {
		expect(makeObjects().safeParse([]).success).toBe(true);
		expect(z.toJSONSchema(makeObjects())).toMatchObject({ "x-aide-key": "key" });
	});
});

describe("list item types", () => {
	it("does not compile for an item that is neither a string schema nor a keyed object", () => {
		const attempts = () => {
			// @ts-expect-error a number item is not a string schema
			list({ item: z.number() });
			// @ts-expect-error an object without a key field is not a keyed item
			list({ item: z.strictObject({ name: z.string() }) });
		};
		expect(attempts).toBeTypeOf("function");
	});
});
