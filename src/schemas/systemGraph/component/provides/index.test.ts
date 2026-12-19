import * as z from "zod";
import { describe, it, expect } from "vitest";
import providesItem from "./index.js";

const surface = {
	key: "session-records",
	type: "surface",
	description: "Each session's logs on disk.",
	kind: ["files"],
	auth: ["local-user"],
};
const channel = {
	key: "audit-website",
	type: "channel",
	description: "Audit jobs.",
	kind: ["listen"],
	auth: ["basic"],
	schema: "https://example.com/audit-website.schema.json",
};

describe("providesItem", () => {
	it.each([[surface], [channel]])("accepts %j", (value) => {
		expect(providesItem.safeParse(value).success).toBe(true);
	});

	it("routes on type: a body under the other type is refused", () => {
		expect(providesItem.safeParse({ ...channel, type: "surface" }).success).toBe(false);
		expect(providesItem.safeParse({ ...surface, type: "channel" }).success).toBe(false);
	});

	it("refuses type queue", () => {
		expect(providesItem.safeParse({ ...surface, type: "queue" }).success).toBe(false);
	});

	it("emits a oneOf of the two item definitions", () => {
		const emitted = z.toJSONSchema(providesItem) as unknown as { oneOf: { $ref: string }[] };
		expect(emitted.oneOf.map((branch) => branch.$ref)).toEqual(["#/$defs/Surface", "#/$defs/Channel"]);
	});
});
