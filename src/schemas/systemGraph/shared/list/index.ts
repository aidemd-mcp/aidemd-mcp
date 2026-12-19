import * as z from "zod";
import type keyedItem from "../item/index.js";

/**
 * A list: an array whose items are unique, for both kinds of list a frontmatter holds. The item
 * is either a string schema, whose values are their own keys, or a strict object schema with
 * `item`'s `key` field, whose keys are those fields. Every second or later occurrence of a key
 * gets its own issue: `<value> appears more than once` at `[index]` for a string, and
 * `key <key> appears more than once` at `[index, "key"]` for an object. `min` and `max` bound the
 * size and emit as `minItems` and `maxItems` when given. The emitted JSON Schema carries
 * `uniqueItems: true` for a list of strings and `"x-aide-key": "key"` for a list of objects, as
 * the item schema decides, never the values.
 */
export default function list<
	T extends z.ZodType<string> | z.ZodObject<{ key: typeof keyedItem.shape.key } & z.ZodRawShape, z.core.$strict>,
>({ item, min, max }: { item: T; min?: number; max?: number }) {
	const atLeast = min === undefined ? z.array(item) : z.array(item).min(min);
	const bounded = max === undefined ? atLeast : atLeast.max(max);
	const ofObjects = item instanceof z.ZodObject;
	return bounded
		.superRefine((values, ctx) => {
			const seen = new Set<string>();
			values.forEach((value, index) => {
				const listed = value as string | { key: string };
				const key = typeof listed === "string" ? listed : listed.key;
				if (seen.has(key)) {
					ctx.addIssue(
						typeof listed === "string"
							? { code: "custom", message: `${key} appears more than once`, path: [index] }
							: { code: "custom", message: `key ${key} appears more than once`, path: [index, "key"] },
					);
				}
				seen.add(key);
			});
		})
		.meta(ofObjects ? { "x-aide-key": "key" } : { uniqueItems: true });
}
