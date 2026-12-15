import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import type { AllowedFolder } from "@/types/readAccess/index.js";
import folderContaining from "./index.js";

const entry: AllowedFolder = { label: "brain", reason: "contract" };
const brain = resolve("/a/brain");
const other = resolve("/a/other");

describe("folderContaining", () => {
	const allowed = { [brain]: entry, [other]: entry };

	it.each([
		["a file inside it", resolve("/a/brain/note.md"), brain],
		["a nested folder inside it", resolve("/a/other/x/y"), other],
		["the key itself", brain, brain],
	])("returns the holding key for %s", (_name, path, expected) => {
		expect(folderContaining({ allowed, path })).toBe(expected);
	});

	it.each([
		["a prefix-sharing neighbour", resolve("/a/brain-md/note.md")],
		["the parent", resolve("/a")],
		["an unrelated path", resolve("/z/y")],
	])("returns null for %s", (_name, path) => {
		expect(folderContaining({ allowed, path })).toBeNull();
	});

	it("returns null for an empty record", () => {
		expect(folderContaining({ allowed: {}, path: brain })).toBeNull();
	});
});
