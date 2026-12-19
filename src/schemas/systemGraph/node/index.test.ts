import { describe, it, expect } from "vitest";
import node from "./index.js";

describe("node", () => {
	it("accepts a node with a key path", () => {
		expect(node.safeParse({ keyPath: "aidemd-supervisor/bridge" }).success).toBe(true);
	});

	it.each([
		["a missing keyPath", {}],
		["a non-kebab key path", { keyPath: "Audits/Worker" }],
		["a trailing slash", { keyPath: "audits/" }],
		["an unknown field", { keyPath: "audits", extra: 1 }],
	])("refuses %s", (_name, value) => {
		expect(node.safeParse(value).success).toBe(false);
	});
});
