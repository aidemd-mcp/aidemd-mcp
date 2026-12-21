import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import writeOnce from "./index.js";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const OTHER_ID = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";

describe("writeOnce", () => {
	let folder: string;
	let file: string;

	beforeEach(async () => {
		folder = await mkdtemp(join(tmpdir(), "machine-id-write-once-"));
		file = join(folder, "machine-id");
	});

	afterEach(async () => {
		await rm(folder, { recursive: true, force: true });
	});

	it("writes the file holding exactly the id and reports written", async () => {
		expect(await writeOnce({ file, id: ID })).toEqual({ written: true });
		expect(await readFile(file, "utf8")).toBe(ID);
		expect(await readdir(folder)).toEqual(["machine-id"]);
	});

	it("reports not written and leaves an existing file's bytes unchanged", async () => {
		await writeFile(file, OTHER_ID);
		expect(await writeOnce({ file, id: ID })).toEqual({ written: false });
		expect(await readFile(file, "utf8")).toBe(OTHER_ID);
		expect(await readdir(folder)).toEqual(["machine-id"]);
	});
});
