import { describe, expect, it } from "vitest";
import deriveKeyPath from "./index.js";

describe("deriveKeyPath", () => {
	it.each([
		["component/aidemd-mcp/component.aide", "aidemd-mcp"],
		["component/aidemd-supervisor/component/bridge/component.aide", "aidemd-supervisor/bridge"],
		["component/a/component/b/component/c/component.aide", "a/b/c"],
	])("derives the key path of %s", (file, keyPath) => {
		expect(deriveKeyPath({ file })).toBe(keyPath);
	});

	it.each([
		["component/Bad/component.aide", "Bad"],
		["component/ok/component/my_part/component.aide", "ok/my_part"],
		["component/A/component/B/component.aide", "A/B"],
	])("keeps a folder name that is not a key as written in %s", (file, keyPath) => {
		expect(deriveKeyPath({ file })).toBe(keyPath);
	});

	it("keeps a folder named component as a key", () => {
		expect(deriveKeyPath({ file: "component/a/component/component/component.aide" })).toBe("a/component");
	});
});
