import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServiceError from "@/error/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";
import readMachineId from "./index.js";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

describe("readMachineId", () => {
	let temp: string;
	let home: string;
	let file: string;

	beforeEach(async () => {
		temp = await mkdtemp(join(tmpdir(), "info-read-machine-id-"));
		home = join(temp, "aidemd");
		vi.stubEnv("AIDEMD_HOME", home);
		file = resolveMachineId().file;
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		await rm(temp, { recursive: true, force: true });
	});

	it("reports none with the resolved file, and creates nothing, when there is no id yet", async () => {
		expect(await readMachineId()).toEqual({ state: "none", file });
		await expect(stat(home)).rejects.toMatchObject({ code: "ENOENT" });
		await expect(stat(file)).rejects.toMatchObject({ code: "ENOENT" });
	});

	it("reports the id held by a valid file", async () => {
		await mkdir(home, { recursive: true });
		await writeFile(file, ID);
		expect(await readMachineId()).toEqual({ state: "present", id: ID, file });
	});

	it.each([
		["an empty file", ""],
		["a file with extra text", `${ID} extra`],
	])("reports broken, with the file and the BROKEN entry's text, for %s and leaves its bytes unchanged", async (_name, text) => {
		await mkdir(home, { recursive: true });
		await writeFile(file, text);
		expect(await readMachineId()).toEqual({ state: "broken", file, message: ServiceError.error.machineId.BROKEN.details.en });
		expect(await readFile(file, "utf8")).toBe(text);
	});

	it("reports unreadable, with the file and the UNREADABLE entry's text, when a folder is at the file's path", async () => {
		await mkdir(file, { recursive: true });
		expect(await readMachineId()).toEqual({ state: "unreadable", file, message: ServiceError.error.machineId.UNREADABLE.details.en });
	});
});
