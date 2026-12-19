import { describe, it, expect } from "vitest";
import channelPort from "./index.js";

const makeChannelPort = (overrides: Record<string, unknown> = {}) => ({
	key: "audit-website",
	node: "audits/rabbitmq",
	type: "channel",
	description: "Audit jobs: a website to crawl and score.",
	kind: ["listen"],
	auth: ["basic"],
	schema: "https://example.com/audit-website.schema.json",
	...overrides,
});

describe("channelPort", () => {
	it("accepts a port carrying node plus every channel field", () => {
		const port = makeChannelPort({ deadLettersFrom: ["audits/rabbitmq#provides/audit-website"] });
		expect(channelPort.safeParse(port).success).toBe(true);
	});

	it.each([
		["a missing node", { node: undefined }],
		["a missing schema", { schema: undefined }],
		["a surface kind", { kind: ["http"] }],
		["type surface", { type: "surface" }],
		["a deadLettersFrom value that is not a port reference", { deadLettersFrom: ["audits/rabbitmq"] }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(channelPort.safeParse(makeChannelPort(overrides)).success).toBe(false);
	});
});
