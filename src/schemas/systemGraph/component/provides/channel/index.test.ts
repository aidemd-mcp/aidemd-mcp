import { describe, it, expect } from "vitest";
import channel from "./index.js";

const makeChannel = (overrides: Record<string, unknown> = {}) => ({
	key: "audit-website",
	type: "channel",
	description: "Audit jobs: a website to crawl and score.",
	kind: ["listen"],
	auth: ["basic"],
	schema: "https://example.com/audit-website.schema.json",
	...overrides,
});

describe("channel", () => {
	it("accepts the doc examples", () => {
		expect(channel.safeParse(makeChannel()).success).toBe(true);
		const dead = makeChannel({
			key: "audit-website-dead",
			kind: ["poll"],
			deadLettersFrom: ["audits/rabbitmq#provides/audit-website"],
		});
		expect(channel.safeParse(dead).success).toBe(true);
	});

	it.each([
		["an unknown field", { extra: 1 }],
		["a missing key", { key: undefined }],
		["a missing description", { description: undefined }],
		["a missing kind", { kind: undefined }],
		["a missing auth", { auth: undefined }],
		["a missing schema", { schema: undefined }],
		["a surface kind", { kind: ["http"] }],
		["duplicate kind values", { kind: ["poll", "poll"] }],
		["a schema that is not http(s)", { schema: "file:///payload.json" }],
		["a docs value that is not http(s)", { docs: "not a url" }],
		["a deadLettersFrom value that is not a provides reference", { deadLettersFrom: ["audits/rabbitmq"] }],
		["a duplicate deadLettersFrom value", { deadLettersFrom: ["a/b#provides/c", "a/b#provides/c"] }],
		["type surface", { type: "surface" }],
	])("refuses %s", (_name, overrides) => {
		expect(channel.safeParse(makeChannel(overrides)).success).toBe(false);
	});
});
