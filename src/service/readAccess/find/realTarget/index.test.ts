import { existsSync } from "node:fs";
import { mkdtemp, mkdir, rm, symlink, writeFile, realpath } from "node:fs/promises";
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

/** A directory link: a junction on Windows (needs no privilege), a symlink elsewhere. */
async function link(target: string, at: string): Promise<void> {
	await symlink(target, at, process.platform === "win32" ? "junction" : "dir");
}

describe("realTarget", () => {
	it("returns the real path of an existing folder", async () => {
		const folder = join(temp, "inside");
		await mkdir(folder);
		expect(await realTarget({ path: folder })).toBe(await realpath(folder));
	});

	it("returns the real parent followed by the missing name", async () => {
		expect(await realTarget({ path: join(temp, "missing") })).toBe(join(await realpath(temp), "missing"));
	});

	it("returns the real ancestor followed by every missing segment", async () => {
		expect(await realTarget({ path: join(temp, "missing", "deeper", "x.aide") })).toBe(join(await realpath(temp), "missing", "deeper", "x.aide"));
	});

	it("returns the real file followed by the child when a file stands where a folder was expected", async () => {
		const file = join(temp, "file.txt");
		await writeFile(file, "x");
		expect(await realTarget({ path: join(file, "child") })).toBe(join(await realpath(file), "child"));
	});

	it("returns null for a dangling directory link and for a path below it", async () => {
		const target = join(temp, "gone");
		const dangling = join(temp, "dangling");
		await mkdir(target);
		await link(target, dangling);
		await rm(target, { recursive: true });
		expect(await realTarget({ path: dangling })).toBeNull();
		expect(await realTarget({ path: join(dangling, "below", "x.md") })).toBeNull();
	});

	it.skipIf(process.platform !== "win32")("returns null for a path whose root does not exist", async () => {
		const letter = "ZYXWVUTSRQPONMLKJIHGFEDCBA".split("").find((l) => !existsSync(`${l}:\\`));
		expect(letter).toBeDefined();
		expect(await realTarget({ path: `${letter}:\\missing\\x.md` })).toBeNull();
	});

	it.each(["ENOENT", "ENOTDIR"])("climbs to the real ancestor on %s as given by the filesystem", async (code) => {
		mockRealpath.mockRejectedValueOnce(Object.assign(new Error(code), { code }));
		expect(await realTarget({ path: join(temp, "missing") })).toBe(join(await realpath(temp), "missing"));
	});

	it("passes any other filesystem error up untouched", async () => {
		const failure = Object.assign(new Error("denied"), { code: "EACCES" });
		mockRealpath.mockRejectedValueOnce(failure);
		await expect(realTarget({ path: "/x" })).rejects.toBe(failure);
	});
});
