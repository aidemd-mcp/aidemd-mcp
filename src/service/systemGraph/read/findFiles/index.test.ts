import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import findFiles from "./index.js";

// The disk cannot be made to refuse one folder the same way on every machine, so the folders named in
// `refusals` answer as refused listings; every other folder is listed from the real disk.
const refusals = vi.hoisted(() => new Map<string, Error>());

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...actual,
		readdir: (...args: Parameters<typeof actual.readdir>) => {
			const error = refusals.get(String(args[0]));
			return error ? Promise.reject(error) : (actual.readdir as (...all: unknown[]) => unknown)(...args);
		},
	};
});

const refusal = (code: string) => Object.assign(new Error(`${code}: refused`), { code });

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
	refusals.clear();
	await rm(root, { recursive: true, force: true });
});

describe("findFiles", () => {
	it("returns a chain at depth 1 and 2 sorted in code-unit order", async () => {
		await put("component/b/component.aide");
		await put("component/b/component/z/component.aide");
		await put("component/a-b/component.aide");
		await put("component/a/component.aide");
		await put("component/a/component/y/component.aide");

		const { components, misplaced } = await findFiles({ root });

		expect(components).toEqual([
			"component/a-b/component.aide",
			"component/a/component.aide",
			"component/a/component/y/component.aide",
			"component/b/component.aide",
			"component/b/component/z/component.aide",
		]);
		expect(misplaced).toEqual([]);
	});

	it("does not return the system file", async () => {
		const { components, misplaced } = await findFiles({ root });

		expect(components).toEqual([]);
		expect(misplaced).toEqual([]);
	});

	it.each([
		["the project root", "component.aide"],
		["a folder that is not under component/", "component/component.aide"],
		["a nested folder off the chain", "component/a/sub/component.aide"],
		["the .aide folder", ".aide/component.aide"],
	])("reports a component.aide at %s as one misplaced file and leaves it out of components", async (_name, path) => {
		await put("component/ok/component.aide");
		await put(path);

		const { components, misplaced } = await findFiles({ root });

		expect(components).toEqual(["component/ok/component.aide"]);
		expect(misplaced).toHaveLength(1);
		expect(misplaced[0]).toMatchObject({ path, type: "component" });
		expect(misplaced[0].message).not.toBe("");
	});

	it.each([
		["the project root", "system.aide"],
		["a component folder", "component/a/system.aide"],
	])("reports a system.aide at %s as one misplaced file", async (_name, path) => {
		await put(path);

		const { components, misplaced } = await findFiles({ root });

		expect(components).toEqual([]);
		expect(misplaced).toHaveLength(1);
		expect(misplaced[0]).toMatchObject({ path, type: "system" });
		expect(misplaced[0].message).not.toBe("");
	});

	it("skips folders every walk skips", async () => {
		await put("node_modules/pkg/component.aide");
		await put("node_modules/pkg/system.aide");

		const { components, misplaced } = await findFiles({ root });

		expect(components).toEqual([]);
		expect(misplaced).toEqual([]);
	});

	it("lists no unreadable folder for a project the disk lists whole", async () => {
		await put("component/a/component.aide");

		expect((await findFiles({ root })).unreadableFolders).toEqual([]);
	});

	describe("a folder the disk refused to list", () => {
		it("returns it with its error code, sorted by path, and still reads every other folder", async () => {
			await put("component/a/component.aide");
			await put("component/a/component/b/component.aide");
			await put("component/a/component/c/component.aide");
			await put("component/z/component.aide");
			refusals.set(join(root, "component", "z"), refusal("EPERM"));
			refusals.set(join(root, "component", "a", "component", "b"), refusal("EACCES"));

			const { components, misplaced, unreadableFolders } = await findFiles({ root });

			expect(unreadableFolders).toEqual([
				{ path: "component/a/component/b", code: "EACCES" },
				{ path: "component/z", code: "EPERM" },
			]);
			expect(components).toEqual(["component/a/component.aide", "component/a/component/c/component.aide"]);
			expect(misplaced).toEqual([]);
		});

		it("returns the whole component folder as unreadable and nothing else when that folder is refused", async () => {
			await put("component/a/component.aide");
			refusals.set(join(root, "component"), refusal("EACCES"));

			const { components, unreadableFolders } = await findFiles({ root });

			expect(components).toEqual([]);
			expect(unreadableFolders).toEqual([{ path: "component", code: "EACCES" }]);
		});

		it("throws the error as it came when the root itself is refused", async () => {
			const error = refusal("EACCES");
			refusals.set(root, error);

			await expect(findFiles({ root })).rejects.toBe(error);
		});

		it("throws an error that is not a filesystem failure as it came", async () => {
			await put("component/a/component.aide");
			const error = new Error("boom");
			refusals.set(join(root, "component", "a"), error);

			await expect(findFiles({ root })).rejects.toBe(error);
		});
	});

	describe("a component named like a folder every walk skips", () => {
		it("reads components named build, dist and coverage, and a child component under one", async () => {
			await put("component/build/component.aide");
			await put("component/build/component/child/component.aide");
			await put("component/dist/component.aide");
			await put("component/a/component/coverage/component.aide");
			await put("component/a/component.aide");

			const { components, misplaced } = await findFiles({ root });

			expect(components).toEqual([
				"component/a/component.aide",
				"component/a/component/coverage/component.aide",
				"component/build/component.aide",
				"component/build/component/child/component.aide",
				"component/dist/component.aide",
			]);
			expect(misplaced).toEqual([]);
		});

		it("still skips a dist next to component/, and a dist inside a component's own folder", async () => {
			await put("component/a/component.aide");
			await put("dist/component.aide");
			await put("component/a/dist/component.aide");

			const { components, misplaced } = await findFiles({ root });

			expect(components).toEqual(["component/a/component.aide"]);
			expect(misplaced).toEqual([]);
		});

		it("never reads node_modules or .git, even directly inside a component folder", async () => {
			await put("component/node_modules/component.aide");
			await put("component/.git/component.aide");
			await put("component/a/component/node_modules/component.aide");

			const { components, misplaced } = await findFiles({ root });

			expect(components).toEqual([]);
			expect(misplaced).toEqual([]);
		});
	});

	it("returns misplaced files sorted by path, each with its path, type and message only", async () => {
		await put("system.aide");
		await put("component.aide");
		await put(".aide/component.aide");

		const { misplaced } = await findFiles({ root });

		expect(misplaced.map((file) => file.path)).toEqual([".aide/component.aide", "component.aide", "system.aide"]);
		expect(misplaced.map((file) => file.type)).toEqual(["component", "component", "system"]);
		expect(Object.keys(misplaced[0]).sort()).toEqual(["message", "path", "type"]);
	});
});
