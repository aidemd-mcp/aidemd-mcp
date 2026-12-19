import * as z from "zod";
import { describe, it, expect } from "vitest";
import componentNode from "./index.js";

const makeProjectNode = (overrides: Record<string, unknown> = {}) => ({
	keyPath: "aidemd-mcp",
	name: "AIDE MCP",
	type: "project",
	source: "https://github.com/aidemd-mcp/aidemd-mcp",
	description: "The AIDE MCP server.",
	provides: [],
	consumes: ["aidemd-supervisor/bridge#provides/notice"],
	...overrides,
});

const makeQueueNode = (overrides: Record<string, unknown> = {}) => ({
	keyPath: "audits/rabbitmq",
	name: "RabbitMQ",
	type: "queue",
	source: "https://github.com/aidemd-mcp/audits",
	description: "The audit queues.",
	provides: [
		{
			key: "audit-website",
			type: "channel",
			description: "Audit jobs: a website to crawl and score.",
			kind: ["listen"],
			auth: ["basic"],
			schema: "https://example.com/audit-website.schema.json",
		},
	],
	...overrides,
});

describe("componentNode", () => {
	it("accepts a project node carrying every frontmatter field plus keyPath", () => {
		expect(componentNode.safeParse(makeProjectNode()).success).toBe(true);
	});

	it("accepts a subcomponent node", () => {
		const node = makeProjectNode({ keyPath: "audits/worker", type: "subcomponent", enqueues: ["audits/rabbitmq#provides/audit-website"] });
		expect(componentNode.safeParse(node).success).toBe(true);
	});

	it("accepts a queue node", () => {
		expect(componentNode.safeParse(makeQueueNode()).success).toBe(true);
	});

	it("accepts a project node with publishes and installs", () => {
		const node = makeProjectNode({
			publishes: [
				{
					key: "system-specification-graph-contract",
					description: "The schemas of the system specification graph.",
					location: "npm:@aidemd-mcp/system-specification-graph-contract",
				},
			],
			installs: ["aidemd-supervisor/bridge#publishes/bridge-client"],
		});
		expect(componentNode.safeParse(node).success).toBe(true);
	});

	it.each([
		["a missing keyPath", makeProjectNode({ keyPath: undefined })],
		["a missing name", makeProjectNode({ name: undefined })],
		["a missing consumes on a project", makeProjectNode({ consumes: undefined })],
		["consumes on a queue", makeQueueNode({ consumes: [] })],
		["publishes on a queue", makeQueueNode({ publishes: [] })],
		["installs on a queue", makeQueueNode({ installs: [] })],
		["an unknown type", makeProjectNode({ type: "service" })],
		["an unknown field", makeProjectNode({ extra: 1 })],
	])("refuses %s", (_name, value) => {
		expect(componentNode.safeParse(value).success).toBe(false);
	});

	it("carries no id of its own or of its variants", () => {
		expect(z.globalRegistry.get(componentNode)?.id).toBeUndefined();
	});
});
