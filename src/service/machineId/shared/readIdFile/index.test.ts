import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import readIdFile from "./index.js";
import isSystemError from "@/service/machineId/shared/isSystemError/index.js";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

describe("readIdFile", () => {
	let folder: string;
	let file: string;

	beforeEach(async () => {
		folder = await mkdtemp(join(tmpdir(), "machine-id-read-"));
		file = join(folder, "machine-id");
	});

	afterEach(async () => {
		await rm(folder, { recursive: true, force: true });
	});

	it("reports missing when the file is absent", async () => {
		expect(await readIdFile({ file })).toEqual({ kind: "missing" });
	});

	it("reports valid with the id when the file holds one UUID", async () => {
		await writeFile(file, ID);
		expect(await readIdFile({ file })).toEqual({ kind: "valid", id: ID });
	});

	it.each([
		["an empty file", ""],
		["a file with extra text", `${ID} extra`],
	])("reports broken for %s", async (_name, text) => {
		await writeFile(file, text);
		expect(await readIdFile({ file })).toEqual({ kind: "broken" });
	});

	it("rejects with a system error when a folder is at the file's path", async () => {
		await mkdir(file);
		const failure = await readIdFile({ file }).then(
			() => null,
			(error: unknown) => error,
		);
		expect(isSystemError(failure)).toBe(true);
	});
});
