import { describe, it, expect } from "vitest";
import providesItemBase from "./index.js";

const makeBase = (overrides: Record<string, unknown> = {}) => ({
	key: "notice",
	type: "surface",
	description: "A notice after each write.",
	kind: ["http"],
	auth: ["none"],
	...overrides,
});

describe("providesItemBase", () => {
	it.each([
		[{}],
		[{ type: "channel", kind: ["poll"] }],
		[{ kind: ["http", "poll"] }],
		[{ docs: "https://example.com/docs" }],
	])("accepts %j", (overrides) => {
		expect(providesItemBase.safeParse(makeBase(overrides)).success).toBe(true);
	});

	it.each([
		["an unknown type", { type: "queue" }],
		["an unknown kind", { kind: ["smtp"] }],
		["an empty kind", { kind: [] }],
		["a missing key", { key: undefined }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(providesItemBase.safeParse(makeBase(overrides)).success).toBe(false);
	});

	it("keeps the field order key, type, description, kind, auth, docs", () => {
		expect(Object.keys(providesItemBase.shape)).toEqual(["key", "type", "description", "kind", "auth", "docs"]);
	});
});
