import { describe, it, expect } from "vitest";
import surfacePort from "./index.js";

const makeSurfacePort = (overrides: Record<string, unknown> = {}) => ({
	key: "notice",
	node: "aidemd-supervisor/bridge",
	type: "surface",
	description: "Notices the bridge pushes out.",
	kind: ["http"],
	auth: ["bearer"],
	...overrides,
});

describe("surfacePort", () => {
	it("accepts a port carrying node plus every surface field", () => {
		const port = makeSurfacePort({ docs: "https://example.com/docs" });
		expect(surfacePort.safeParse(port).success).toBe(true);
	});

	it.each([
		["a missing node", { node: undefined }],
		["a missing key", { key: undefined }],
		["a missing description", { description: undefined }],
		["a channel kind", { kind: ["poll"] }],
		["type channel", { type: "channel" }],
		["an unknown field", { extra: 1 }],
	])("refuses %s", (_name, overrides) => {
		expect(surfacePort.safeParse(makeSurfacePort(overrides)).success).toBe(false);
	});
});
