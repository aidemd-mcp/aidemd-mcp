import { describe, it, expect } from "vitest";
import port from "./index.js";

describe("port", () => {
	it("accepts a port with a key and a node", () => {
		expect(port.safeParse({ key: "notice", node: "aidemd-supervisor/bridge" }).success).toBe(true);
	});

	it.each([
		["a missing key", { node: "aidemd-supervisor/bridge" }],
		["a missing node", { key: "notice" }],
		["a non-kebab key", { key: "Notice", node: "aidemd-supervisor/bridge" }],
		["a node that is not a key path", { key: "notice", node: "Bridge" }],
		["an unknown field", { key: "notice", node: "bridge", extra: 1 }],
	])("refuses %s", (_name, value) => {
		expect(port.safeParse(value).success).toBe(false);
	});
});
