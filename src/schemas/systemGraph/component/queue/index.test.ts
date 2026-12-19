import * as z from "zod";
import { describe, it, expect } from "vitest";
import queue from "./index.js";

const makeQueue = (overrides: Record<string, unknown> = {}) => ({
	name: "Audit Job Channels",
	type: "queue",
	source: "https://github.com/aidemd-mcp/aidemd-mcp",
	description: "The audits job channels.",
	provides: [
		{ key: "audit-website", type: "channel", description: "Crawl one site.", kind: ["listen"], auth: ["basic"], schema: "https://example.com/s.json" },
	],
	...overrides,
});

describe("queue", () => {
	it("accepts a queue with a channel", () => {
		expect(queue.safeParse(makeQueue()).success).toBe(true);
	});

	it.each([
		["consumes", { consumes: [] }],
		["enqueues", { enqueues: ["a#provides/b"] }],
		["dequeues", { dequeues: ["a#provides/b"] }],
		["publishes []", { publishes: [] }],
		["installs []", { installs: [] }],
		["provides []", { provides: [] }],
		["a surface item", { provides: [{ key: "s", type: "surface", description: "d", kind: ["http"], auth: ["none"] }] }],
		["type project", { type: "project" }],
	])("refuses %s", (_name, overrides) => {
		expect(queue.safeParse(makeQueue(overrides)).success).toBe(false);
	});

	it("carries its id and description", () => {
		expect(z.globalRegistry.get(queue)?.id).toBe("Queue");
		expect(z.globalRegistry.get(queue)?.description).toBe(
			"The frontmatter of a queue: a medium that provides channels, with no consumes, enqueues, dequeues, publishes or installs.",
		);
	});
});
