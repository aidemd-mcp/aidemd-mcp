import { describe, it, expect } from "vitest";
import type { ChannelPort, PublishesPort, SurfacePort } from "@/types/systemGraph/index.js";
import toReference from "./index.js";

function makeSurface(): SurfacePort {
	return { node: "audits/worker-api", key: "enqueue-jobs", type: "surface", kind: ["http"], description: "Jobs.", auth: ["none"] };
}

function makeChannel(): ChannelPort {
	return {
		node: "audits/rabbitmq",
		key: "audit-website",
		type: "channel",
		kind: ["poll"],
		description: "Audits.",
		auth: ["none"],
		schema: "https://example.com/schema.json",
	};
}

function makePublishes(): PublishesPort {
	return {
		node: "aidemd/contract",
		key: "contract",
		description: "The contract.",
		location: "npm:@aidemd-mcp/contract",
	};
}

describe("toReference", () => {
	it("names a surface under provides", () => {
		expect(toReference({ port: makeSurface() })).toBe("audits/worker-api#provides/enqueue-jobs");
	});

	it("names a channel under provides", () => {
		expect(toReference({ port: makeChannel() })).toBe("audits/rabbitmq#provides/audit-website");
	});

	it("names a published package under publishes", () => {
		expect(toReference({ port: makePublishes() })).toBe("aidemd/contract#publishes/contract");
	});
});
