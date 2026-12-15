import { describe, it, expect } from "vitest";
import isInside from "./index.js";

describe("isInside", () => {
	it.each([
		["the folder itself", "/a/brain", "/a/brain"],
		["a direct child", "/a/brain", "/a/brain/note.md"],
		["a child two levels down", "/a/brain", "/a/brain/x/y"],
	])("is true for %s", (_name, folder, path) => {
		expect(isInside({ folder, path })).toBe(true);
	});

	it.each([
		["a sibling sharing the name's beginning", "/a/brain", "/a/brain-md"],
		["a sibling sharing the name with a dot", "/a/brain", "/a/brain.md"],
		["the parent", "/a/brain", "/a"],
		["an unrelated folder", "/a/brain", "/b/brain"],
	])("is false for %s", (_name, folder, path) => {
		expect(isInside({ folder, path })).toBe(false);
	});

	it.skipIf(process.platform !== "win32")("is false for the same-named folder on another drive", () => {
		expect(isInside({ folder: "C:\\x\\brain", path: "D:\\x\\brain" })).toBe(false);
	});

	it.skipIf(process.platform !== "win32")("is false for a sibling sharing the name's beginning on Windows", () => {
		expect(isInside({ folder: "C:\\x\\brain", path: "C:\\x\\brain.md" })).toBe(false);
		expect(isInside({ folder: "C:\\x\\brain", path: "C:\\x\\brain\\note.md" })).toBe(true);
	});
});
