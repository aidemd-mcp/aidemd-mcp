import { describe, it, expect } from "vitest";
import * as z from "zod";
import * as legacy from "./index.js";
import { componentSchema, kindSchema, faultRuleSchema, componentGraphSchema } from "./index.js";

const SCHEMAS = [
	"nameSchema",
	"kindSchema",
	"surfaceReferenceSchema",
	"surfaceSchema",
	"componentSchema",
	"documentSchema",
	"faultRuleSchema",
	"faultSchema",
	"systemIntentSchema",
	"graphComponentSchema",
	"componentConsumeSchema",
	"componentGraphSchema",
];

describe("legacy schemas barrel", () => {
	it("exports exactly the twelve legacy schemas", () => {
		expect(Object.keys(legacy).sort()).toEqual([...SCHEMAS].sort());
	});

	it.each(SCHEMAS)("exports %s as a zod schema", (name) => {
		expect((legacy as Record<string, unknown>)[name]).toBeInstanceOf(z.ZodType);
	});

	it("keeps the legacy kind list in order", () => {
		expect(kindSchema.options).toEqual(["http", "websocket", "grpc", "queue", "database", "files", "cli", "mcp", "other"]);
	});

	it("keeps the decided fault rule list in order", () => {
		expect(faultRuleSchema.options).toEqual([
			"unreadable",
			"no-frontmatter",
			"frontmatter-syntax",
			"invalid-field",
			"component-body",
			"missing-strategy",
			"extra-section",
			"misplaced-file",
			"invalid-folder-name",
			"missing-parent",
			"unresolved-consume",
		]);
	});

	it("validates a minimal graph through the barrel", () => {
		const result = componentGraphSchema.safeParse({
			system: null,
			components: [
				{
					path: "aidemd-mcp",
					parent: null,
					file: "component/aidemd-mcp/component.aide",
					page: {
						source: "https://github.com/aidemd-mcp/aidemd-mcp",
						description: "The MCP server.",
						consumes: [],
						provides: [{ name: "tools", description: "The tools.", kind: "mcp", auth: ["local-user"] }],
					},
				},
			],
			consumes: [],
			faults: [],
		});
		expect(result.success).toBe(true);
	});

	it("validates a full component page through the barrel", () => {
		const result = componentSchema.safeParse({
			source: "https://github.com/aidemd-mcp/aidemd-supervisor",
			description: "The supervisor that runs agents for the suite.",
			consumes: ["aidemd-mcp/surface/session-records"],
			provides: [
				{
					name: "supervisor-api",
					description: "Starts and stops supervised sessions.",
					kind: "http",
					auth: ["bearer", "session"],
					docs: "https://example.com/docs/api",
				},
			],
		});
		expect(result.success).toBe(true);
	});
});
