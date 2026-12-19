import { describe, it, expect } from "vitest";
import locateComponent from "./index.js";

describe("locateComponent", () => {
	it.each([
		["component/aidemd-mcp/component.aide", "aidemd-mcp", null],
		["component/aidemd-supervisor/component/bridge/component.aide", "aidemd-supervisor/bridge", "aidemd-supervisor"],
		["component/a/component/b/component/c/component.aide", "a/b/c", "a/b"],
	])("locates %s", (file, path, parent) => {
		expect(locateComponent({ file })).toEqual({ path, parent, faults: [] });
	});

	it.each([
		["component/Bad/component.aide", "Bad", "Bad", null],
		["component/ok/component/my_part/component.aide", "ok/my_part", "my_part", "ok"],
	])("faults a folder name that is not a plain name in %s", (file, path, segment, parent) => {
		expect(locateComponent({ file })).toEqual({
			path,
			parent,
			faults: [
				{
					file,
					rule: "invalid-folder-name",
					component: path,
					message: `Component folder ${segment} must be a plain name: lowercase letters and digits, words joined by single hyphens.`,
				},
			],
		});
	});

	it("gives one fault per bad segment", () => {
		const { faults } = locateComponent({ file: "component/A/component/B/component.aide" });
		expect(faults.map((fault) => fault.rule)).toEqual(["invalid-folder-name", "invalid-folder-name"]);
	});
});
