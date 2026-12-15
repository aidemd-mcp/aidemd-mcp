import { mkdtemp, mkdir, rm, writeFile, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return { ...actual, realpath: vi.fn(actual.realpath) };
});

import realTarget from "./index.js";

const mockRealpath = vi.mocked(realpath);

let temp: string;

beforeEach(async () => {
	temp = await mkdtemp(join(tmpdir(), "realtarget-"));
});

afterEach(async () => {
	await rm(temp, { recursive: true, force: true });
});

describe("realTarget", () => {
	it("returns the real path of an existing folder", async () => {
		const folder = join(temp, "inside");
		await mkdir(folder);
		expect(await realTarget({ path: folder })).toBe(await realpath(folder));
	});

	it("returns null for a path that does not exist", async () => {
		expect(await realTarget({ path: join(temp, "missing") })).toBeNull();
	});

	it("returns null when a file stands where a folder was expected", async () => {
		const file = join(temp, "file.txt");
		await writeFile(file, "x");
		expect(await realTarget({ path: join(file, "child") })).toBeNull();
	});

	it.each(["ENOENT", "ENOTDIR"])("returns null on %s as given by the filesystem", async (code) => {
		mockRealpath.mockRejectedValueOnce(Object.assign(new Error(code), { code }));
		expect(await realTarget({ path: "/x" })).toBeNull();
	});

	it("passes any other filesystem error up untouched", async () => {
		const failure = Object.assign(new Error("denied"), { code: "EACCES" });
		mockRealpath.mockRejectedValueOnce(failure);
		await expect(realTarget({ path: "/x" })).rejects.toBe(failure);
	});
});
