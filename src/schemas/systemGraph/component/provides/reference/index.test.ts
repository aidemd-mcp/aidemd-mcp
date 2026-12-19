import { describe, it, expect } from "vitest";
import * as z from "zod";
import providesReference from "./index.js";

const MESSAGE =
	"must point at a provides item: a key path, then #provides/ and the item's key, such as audits/rabbitmq#provides/audit-website";

describe("providesReference", () => {
	it.each(["audits/rabbitmq#provides/audit-website", "aidemd-supervisor/bridge#provides/notice", "a#provides/b"])(
		"accepts %j",
		(value) => {
			expect(providesReference.safeParse(value).success).toBe(true);
		},
	);

	it.each([
		"",
		"a",
		"a#provides",
		"a#provides/",
		"a#provides/B",
		"a#provides/b/c",
		"a#consumes/b",
		"a#provides/b/deadLettersFrom",
		"#provides/b",
		"A#provides/b",
	])("refuses %j with the provides reference message", (value) => {
		const result = providesReference.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});

	it("emits as the ProvidesReference definition", () => {
		const emitted = z.toJSONSchema(z.object({ a: providesReference })) as unknown as {
			$defs: Record<string, { description: string }>;
			properties: { a: { $ref: string } };
		};
		expect(emitted.properties.a.$ref).toBe("#/$defs/ProvidesReference");
		expect(emitted.$defs.ProvidesReference?.description).toBe("A key path, #provides/ and the key of the surface or channel it points at.");
	});
});
