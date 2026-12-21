import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServiceError from "@/error/index.js";
import resetId from "@/service/telemetry/consent/resetId/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";
import resolveTelemetry from "@/util/runtimePaths/resolveTelemetry/index.js";
import read from "../read/index.js";
import parseIdText from "../shared/parseIdText/index.js";
import create from "./index.js";
import writeOnce from "./writeOnce/index.js";

vi.mock("./writeOnce/index.js", async (importOriginal) => {
	const original = await importOriginal<typeof import("./writeOnce/index.js")>();
	return { default: vi.fn(original.default) };
});

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const OTHER_ID = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";

describe("create", () => {
	let temp: string;
	let home: string;
	let file: string;

	beforeEach(async () => {
		temp = await mkdtemp(join(tmpdir(), "machine-id-service-create-"));
		home = join(temp, "aidemd");
		vi.stubEnv("AIDEMD_HOME", home);
		file = resolveMachineId().file;
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		await rm(temp, { recursive: true, force: true });
	});

	it("creates the folder and the file holding exactly one UUID, which read then returns", async () => {
		const { data, error } = await create();
		expect(error).toBeUndefined();
		expect(data?.created).toBe(true);
		expect(data?.file).toBe(file);
		expect((await stat(home)).isDirectory()).toBe(true);
		const text = await readFile(file, "utf8");
		expect(parseIdText({ text })).toBe(data?.id);
		expect(text).toBe(data?.id);
		expect((await read()).data).toEqual({ id: data?.id, file });
	});

	it("answers the same id with created false on a second call, bytes unchanged", async () => {
		const first = await create();
		const before = await readFile(file, "utf8");
		const second = await create();
		expect(second.error).toBeUndefined();
		expect(second.data).toEqual({ id: first.data?.id, created: false, file });
		expect(await readFile(file, "utf8")).toBe(before);
	});

	it("answers an existing valid file's id with created false, bytes unchanged", async () => {
		await mkdir(home, { recursive: true });
		await writeFile(file, `${ID}\n`);
		const { data, error } = await create();
		expect(error).toBeUndefined();
		expect(data).toEqual({ id: ID, created: false, file });
		expect(await readFile(file, "utf8")).toBe(`${ID}\n`);
	});

	it.each([
		["an empty file", ""],
		["a file with extra text", `${ID} extra`],
	])("answers BROKEN for %s and leaves its bytes unchanged", async (_name, text) => {
		await mkdir(home, { recursive: true });
		await writeFile(file, text);
		const { data, error } = await create();
		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.machineId.BROKEN.code);
		expect(await readFile(file, "utf8")).toBe(text);
	});

	it("answers UNREADABLE when a folder is at the file's path, and leaves it untouched", async () => {
		await mkdir(file, { recursive: true });
		const { data, error } = await create();
		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.machineId.UNREADABLE.code);
		expect((await stat(file)).isDirectory()).toBe(true);
		expect(await readdir(file)).toEqual([]);
	});

	it("reports one id from five creates started together, exactly one of them created", async () => {
		const results = await Promise.all(Array.from({ length: 5 }, () => create()));
		for (const result of results) expect(result.error).toBeUndefined();
		const ids = new Set(results.map((result) => result.data?.id));
		expect(ids.size).toBe(1);
		expect(results.filter((result) => result.data?.created).length).toBe(1);
		expect(await readFile(file, "utf8")).toBe([...ids][0]);
		expect(await readdir(dirname(file))).toEqual(["machine-id"]);
	});

	it("reports the other process's id when it wrote between the read and the write", async () => {
		vi.mocked(writeOnce).mockImplementationOnce(async () => {
			await writeFile(file, OTHER_ID);
			return { written: false };
		});
		const { data, error } = await create();
		expect(error).toBeUndefined();
		expect(data).toEqual({ id: OTHER_ID, created: false, file });
	});

	it("answers NOT_CREATED when writeOnce rejects with a system error", async () => {
		const failure = Object.assign(new Error("denied"), { code: "EACCES" });
		vi.mocked(writeOnce).mockRejectedValueOnce(failure);
		const { data, error } = await create();
		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.machineId.NOT_CREATED.code);
	});

	it("answers UNEXPECTED when writeOnce fails with something that is not a system error", async () => {
		vi.mocked(writeOnce).mockRejectedValueOnce(new Error("bug"));
		const { data, error } = await create();
		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.UNEXPECTED.code);
	});

	it("creates the id with telemetry off, and writes no telemetry setting", async () => {
		vi.stubEnv("DO_NOT_TRACK", "1");
		const { data, error } = await create();
		expect(error).toBeUndefined();
		expect(data?.created).toBe(true);
		await expect(stat(resolveTelemetry().settingFile)).rejects.toMatchObject({ code: "ENOENT" });
	});

	it("is left unchanged by telemetry's resetId", async () => {
		await create();
		const before = await readFile(file, "utf8");
		await resetId();
		expect(await readFile(file, "utf8")).toBe(before);
	});
});
