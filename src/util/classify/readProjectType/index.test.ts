import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return { ...actual, stat: vi.fn(actual.stat) };
});

import { stat } from "node:fs/promises";
import readProjectType from "./index.js";

let root: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "read-project-type-"));
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
	vi.clearAllMocks();
});

describe("readProjectType", () => {
	it("is system when .aide/system.aide is a file", async () => {
		await mkdir(join(root, ".aide"));
		await writeFile(join(root, ".aide", "system.aide"), "x");
		expect(await readProjectType({ root })).toBe("system");
	});

	it("is app when there is no .aide folder", async () => {
		expect(await readProjectType({ root })).toBe("app");
	});

	it("is app when .aide holds no system.aide", async () => {
		await mkdir(join(root, ".aide"));
		await writeFile(join(root, ".aide", "intent.aide"), "x");
		expect(await readProjectType({ root })).toBe("app");
	});

	it("is app when system.aide is a folder", async () => {
		await mkdir(join(root, ".aide", "system.aide"), { recursive: true });
		expect(await readProjectType({ root })).toBe("app");
	});

	it("is app when .aide is a plain file (ENOTDIR)", async () => {
		await writeFile(join(root, ".aide"), "x");
		expect(await readProjectType({ root })).toBe("app");
	});

	it("rethrows an unexpected filesystem error unchanged", async () => {
		const denied = Object.assign(new Error("permission denied"), { code: "EACCES" });
		vi.mocked(stat).mockRejectedValueOnce(denied);
		await expect(readProjectType({ root })).rejects.toBe(denied);
	});
});
