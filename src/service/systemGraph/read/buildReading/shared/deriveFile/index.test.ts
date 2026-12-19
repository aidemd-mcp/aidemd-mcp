import { describe, it, expect } from "vitest";
import deriveFile from "./index.js";

describe("deriveFile", () => {
	it.each([
		["a", "component/a/component.aide"],
		["a/b", "component/a/component/b/component.aide"],
		["audits/worker-api", "component/audits/component/worker-api/component.aide"],
		["a/component", "component/a/component/component/component.aide"],
		["a/b/c", "component/a/component/b/component/c/component.aide"],
	])("gives the file of %s", (keyPath, file) => {
		expect(deriveFile({ keyPath })).toBe(file);
	});
});
