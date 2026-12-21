import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServiceError from "@/error/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";
import read from "./index.js";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const OTHER_ID = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";

describe("read", () => {
	let temp: string;
	let home: string;
	let file: string;

	beforeEach(async () => {
		temp = await mkdtemp(join(tmpdir(), "machine-id-service-read-"));
		home = join(temp, "aidemd");
		vi.stubEnv("AIDEMD_HOME", home);
		file = resolveMachineId().file;
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		await rm(temp, { recursive: true, force: true });
	});

	it("answers no id yet, and creates nothing, when the folder does not exist", async () => {
		const { data, error } = await read();
		expect(error).toBeUndefined();
		expect(data).toEqual({ id: null, file });
		await expect(stat(home)).rejects.toMatchObject({ code: "ENOENT" });
	});

	it("answers the id held by a valid file", async () => {
		await mkdir(home, { recursive: true });
		await writeFile(file, ID);
		const { data, error } = await read();
		expect(error).toBeUndefined();
		expect(data).toEqual({ id: ID, file });
	});

	it.each([
		["an empty file", ""],
		["a file with extra text", `${ID} extra`],
		["a file with two UUIDs", `${ID}\n${OTHER_ID}\n`],
	])("answers BROKEN for %s and leaves its bytes unchanged", async (_name, text) => {
		await mkdir(home, { recursive: true });
		await writeFile(file, text);
		const { data, error } = await read();
		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.machineId.BROKEN.code);
		expect(await readFile(file, "utf8")).toBe(text);
	});

	it("answers UNREADABLE when a folder is at the file's path", async () => {
		await mkdir(file, { recursive: true });
		const { data, error } = await read();
		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.machineId.UNREADABLE.code);
	});
});
