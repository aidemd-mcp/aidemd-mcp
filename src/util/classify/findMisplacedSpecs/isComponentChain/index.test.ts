import { describe, it, expect } from "vitest";
import isComponentChain from "./index.js";

describe("isComponentChain", () => {
	it.each([
		"component/aidemd-cloud",
		"component/aidemd-supervisor/component/bridge",
		"component/a/component/b/component/c",
	])("is true for %s", (folder) => {
		expect(isComponentChain(folder)).toBe(true);
	});

	it.each([
		"",
		".aide",
		"component",
		"component/a/component",
		"component/a/sub",
		"docs/component/a",
		"Component/a",
		"component//component/a",
		"component/",
	])("is false for %j", (folder) => {
		expect(isComponentChain(folder)).toBe(false);
	});
});
