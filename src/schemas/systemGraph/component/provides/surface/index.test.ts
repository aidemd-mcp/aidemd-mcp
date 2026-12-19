import { describe, it, expect } from "vitest";
import surface from "./index.js";

const makeSurface = (overrides: Record<string, unknown> = {}) => ({
	key: "session-records",
	type: "surface",
	description: "Each session's logs, presence and status on disk.",
	kind: ["files"],
	auth: ["local-user"],
	...overrides,
});

describe("surface", () => {
	it("accepts the doc example", () => {
		expect(surface.safeParse(makeSurface()).success).toBe(true);
	});

	it("accepts docs, several kinds and auth none alone", () => {
		const item = makeSurface({ docs: "https://example.com/docs", kind: ["http", "websocket"], auth: ["none"] });
		expect(surface.safeParse(item).success).toBe(true);
	});

	it.each([
		["an unknown field", { extra: 1 }],
		["a missing key", { key: undefined }],
		["a missing description", { description: undefined }],
		["a missing kind", { kind: undefined }],
		["a missing auth", { auth: undefined }],
		["an empty kind", { kind: [] }],
		["a channel kind", { kind: ["poll"] }],
		["duplicate kind values", { kind: ["http", "http"] }],
		["a docs value that is not http(s)", { docs: "ftp://example.com" }],
		["a non-kebab key", { key: "Session Records" }],
		["type channel", { type: "channel" }],
	])("refuses %s", (_name, overrides) => {
		expect(surface.safeParse(makeSurface(overrides)).success).toBe(false);
	});
});
