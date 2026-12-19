import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import readText from "./index.js";

const state = vi.hoisted(() => ({ failWith: null as Error | null }));

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...actual,
		readFile: (...args: Parameters<typeof actual.readFile>) => {
			if (state.failWith) return Promise.reject(state.failWith);
			return actual.readFile(...args);
		},
	};
});

const FILE = ".aide/system.aide";

let root: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "read-text-"));
	state.failWith = null;
});

afterEach(async () => {
	state.failWith = null;
	await rm(root, { recursive: true, force: true });
});

describe("readText", () => {
	it("returns the path as given and the text as written", async () => {
		await mkdir(join(root, ".aide"), { recursive: true });
		await writeFile(join(root, FILE), "---\r\nname: x\r\n---\r\n");

		expect(await readText({ root, path: FILE })).toEqual({ path: FILE, text: "---\r\nname: x\r\n---\r\n" });
	});

	it("returns the error's code as data for a file that is not there", async () => {
		expect(await readText({ root, path: FILE })).toEqual({ path: FILE, unreadable: "ENOENT" });
	});

	it("returns the error's code as data for a path that is a folder", async () => {
		await mkdir(join(root, FILE), { recursive: true });

		const source = await readText({ root, path: FILE });

		expect(source).toMatchObject({ path: FILE });
		expect("unreadable" in source && source.unreadable).toMatch(/^[A-Z]+$/);
	});

	it("does not catch a rejection that is not a filesystem failure", async () => {
		const boom = new Error("boom");
		state.failWith = boom;

		await expect(readText({ root, path: FILE })).rejects.toBe(boom);
	});
});
