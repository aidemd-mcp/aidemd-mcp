import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import isFileError from "./index.js";

describe("isFileError", () => {
	let dir: string;

	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), "is-file-error-"));
		await mkdir(join(dir, "folder"));
	});

	afterAll(async () => {
		await rm(dir, { recursive: true, force: true });
	});

	it("is true for the error readFile rejects with on a missing path", async () => {
		const err = await readFile(join(dir, "missing.aide"), "utf8").catch((e: unknown) => e);
		expect(isFileError(err)).toBe(true);
		expect((err as NodeJS.ErrnoException).code).toBe("ENOENT");
	});

	it("is true for the error readFile rejects with on a folder", async () => {
		const err = await readFile(join(dir, "folder"), "utf8").catch((e: unknown) => e);
		expect(isFileError(err)).toBe(true);
	});

	it.each([
		["a plain Error", new Error("boom")],
		["an Error with a numeric code", Object.assign(new Error("boom"), { code: 42 })],
		["a string", "ENOENT"],
		["null", null],
		["an object with a code that is not an Error", { code: "ENOENT" }],
	])("is false for %s", (_label, value) => {
		expect(isFileError(value)).toBe(false);
	});
});
