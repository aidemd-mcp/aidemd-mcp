import { describe, it, expect } from "vitest";
import * as z from "zod";
import providesReference from "../../provides/reference/index.js";
import publishesReference from "./index.js";

const MESSAGE =
	"must point at a publishes item: a key path, then #publishes/ and the item's key, such as aidemd-mcp#publishes/system-specification-graph-contract";

describe("publishesReference", () => {
	it.each(["aidemd-mcp#publishes/system-specification-graph-contract", "aidemd-supervisor/bridge#publishes/client", "a#publishes/b"])(
		"accepts %j",
		(value) => {
			expect(publishesReference.safeParse(value).success).toBe(true);
		},
	);

	it.each([
		"",
		"a",
		"a#publishes",
		"a#publishes/",
		"a#publishes/B",
		"a#publishes/b/c",
		"a#installs/b",
		"a#provides/b",
		"#publishes/b",
		"A#publishes/b",
	])("refuses %j with the publishes reference message", (value) => {
		const result = publishesReference.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});

	it("refuses a provides reference, and providesReference refuses a publishes one", () => {
		expect(publishesReference.safeParse("a#provides/b").success).toBe(false);
		expect(providesReference.safeParse("a#publishes/b").success).toBe(false);
	});

	it("emits as the PublishesReference definition", () => {
		const emitted = z.toJSONSchema(z.object({ a: publishesReference })) as unknown as {
			$defs: Record<string, { description: string }>;
			properties: { a: { $ref: string } };
		};
		expect(emitted.properties.a.$ref).toBe("#/$defs/PublishesReference");
		expect(emitted.$defs.PublishesReference?.description).toBe("A key path, #publishes/ and the key of the published package it points at.");
	});
});
