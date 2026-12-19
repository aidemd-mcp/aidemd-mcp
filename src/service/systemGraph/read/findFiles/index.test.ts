import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import findFiles from "./index.js";

const SYSTEM_FILE = ".aide/system.aide";

let root: string;

/** Writes a small `.aide` file at the project-relative path, creating its folders. */
async function put(relativePath: string): Promise<void> {
	const full = join(root, relativePath);
	await mkdir(dirname(full), { recursive: true });
	await writeFile(full, "---\nname: x\n---\n");
}

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "find-files-"));
	await put(SYSTEM_FILE);
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

describe("findFiles", () => {
	it("returns a chain at depth 1 and 2 sorted in code-unit order", async () => {
		await put("component/b/component.aide");
		await put("component/b/component/z/component.aide");
		await put("component/a-b/component.aide");
		await put("component/a/component.aide");
		await put("component/a/component/y/component.aide");

		const { components, faults } = await findFiles({ root });

		expect(components).toEqual([
			"component/a-b/component.aide",
			"component/a/component.aide",
			"component/a/component/y/component.aide",
			"component/b/component.aide",
			"component/b/component/z/component.aide",
		]);
		expect(faults).toEqual([]);
	});

	it("does not return the system file", async () => {
		const { components, faults } = await findFiles({ root });

		expect(components).toEqual([]);
		expect(faults).toEqual([]);
	});

	it.each([
		["the project root", "component.aide"],
		["a folder that is not under component/", "component/component.aide"],
		["a nested folder off the chain", "component/a/sub/component.aide"],
		["the .aide folder", ".aide/component.aide"],
	])("reports a component.aide at %s as one misplaced-file fault and leaves it out of components", async (_name, path) => {
		await put("component/ok/component.aide");
		await put(path);

		const { components, faults } = await findFiles({ root });

		expect(components).toEqual(["component/ok/component.aide"]);
		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ file: path, rule: "misplaced-file" });
		expect(faults[0].message).not.toBe("");
	});

	it.each([
		["the project root", "system.aide"],
		["a component folder", "component/a/system.aide"],
	])("reports a system.aide at %s as one misplaced-file fault", async (_name, path) => {
		await put(path);

		const { components, faults } = await findFiles({ root });

		expect(components).toEqual([]);
		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ file: path, rule: "misplaced-file" });
	});

	it("skips folders every walk skips", async () => {
		await put("node_modules/pkg/component.aide");
		await put("node_modules/pkg/system.aide");

		const { components, faults } = await findFiles({ root });

		expect(components).toEqual([]);
		expect(faults).toEqual([]);
	});

	it("carries the file, rule and message only", async () => {
		await put("component.aide");

		const { faults } = await findFiles({ root });

		expect(Object.keys(faults[0]).sort()).toEqual(["file", "message", "rule"]);
	});
});
