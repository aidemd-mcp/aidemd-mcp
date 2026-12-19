import { describe, it, expect } from "vitest";
import * as z from "zod";
import * as system from "./index.js";
import { authMethod, surfaceKind, channelKind } from "./index.js";

const SCHEMAS = [
	"system",
	"component",
	"project",
	"subcomponent",
	"queue",
	"componentBase",
	"providesItem",
	"providesItemBase",
	"providesReference",
	"surface",
	"surfaceKind",
	"channel",
	"channelKind",
	"publishesItem",
	"publishesReference",
	"location",
	"auth",
	"authMethod",
	"source",
	"node",
	"componentNode",
	"port",
	"surfacePort",
	"channelPort",
	"publishesPort",
	"edge",
	"edgeBase",
	"consumesEdge",
	"enqueuesEdge",
	"dequeuesEdge",
	"installsEdge",
	"key",
	"keyPath",
	"item",
	"reference",
	"link",
	"text",
];

describe("system specification graph schemas barrel", () => {
	it("exports exactly the schemas", () => {
		expect(Object.keys(system).sort()).toEqual([...SCHEMAS].sort());
	});

	it.each(SCHEMAS)("exports %s as a zod schema", (name) => {
		expect((system as Record<string, unknown>)[name]).toBeInstanceOf(z.ZodType);
	});

	it("keeps the decided surface kind list in order", () => {
		expect(surfaceKind.options).toEqual(["http", "websocket", "grpc", "files", "cli", "mcp", "other"]);
	});

	it("keeps the decided channel kind list in order", () => {
		expect(channelKind.options).toEqual(["poll", "listen"]);
	});

	it("keeps the decided auth list in order", () => {
		expect(authMethod.options).toEqual([
			"none",
			"api-key",
			"basic",
			"bearer",
			"session",
			"oauth2",
			"oidc",
			"iam",
			"mtls",
			"signature",
			"one-time-code",
			"local-user",
			"other",
		]);
	});
});
