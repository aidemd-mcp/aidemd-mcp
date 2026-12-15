import { describe, it, expect } from "vitest";
import * as z from "zod";
import * as system from "./index.js";
import { componentSchema, kindSchema, authSchema } from "./index.js";

const NAMES = [
	"nameSchema",
	"textSchema",
	"kindSchema",
	"authSchema",
	"sourceSchema",
	"surfaceReferenceSchema",
	"surfaceSchema",
	"componentSchema",
	"documentSchema",
];

describe("system schemas barrel", () => {
	it("exports exactly the nine schemas", () => {
		expect(Object.keys(system).sort()).toEqual([...NAMES].sort());
	});

	it.each(NAMES)("exports %s as a zod schema", (name) => {
		expect((system as Record<string, unknown>)[name]).toBeInstanceOf(z.ZodType);
	});

	it("keeps the decided kind list in order", () => {
		expect(kindSchema.options).toEqual(["http", "websocket", "grpc", "queue", "database", "files", "cli", "mcp", "other"]);
	});

	it("keeps the decided auth list in order", () => {
		expect(authSchema.options).toEqual([
			"none",
			"api-key",
			"basic",
			"bearer",
			"session",
			"oauth2",
			"oidc",
			"mtls",
			"signature",
			"one-time-code",
			"local-user",
			"other",
		]);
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
