import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServiceError from "@/error/index.js";
import machineId from "@/service/machineId/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";
import createMachineId from "./index.js";

vi.mock("@/service/machineId/index.js", () => ({
	default: { read: vi.fn(), create: vi.fn() },
}));

const create = machineId.create as ReturnType<typeof vi.fn>;

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

describe("createMachineId", () => {
	let file: string;

	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubEnv("AIDEMD_HOME", resolve("aidemd-fixed-home"));
		file = resolveMachineId().file;
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("reports a freshly written id as created", async () => {
		create.mockResolvedValue({ data: { id: ID, created: true, file } });
		expect(await createMachineId()).toEqual({ state: "created", id: ID, file });
	});

	it("reports an id that was already there as present", async () => {
		create.mockResolvedValue({ data: { id: ID, created: false, file } });
		expect(await createMachineId()).toEqual({ state: "present", id: ID, file });
	});

	it("reports BROKEN as broken, with the file and the entry's text", async () => {
		const error = new ServiceError(ServiceError.error.machineId.BROKEN, { context: { file } });
		create.mockResolvedValue({ error });
		expect(await createMachineId()).toEqual({ state: "broken", file, message: error.details.en });
	});

	it("reports UNREADABLE as unreadable, with the file and the entry's text", async () => {
		const error = new ServiceError(ServiceError.error.machineId.UNREADABLE, { context: { file } });
		create.mockResolvedValue({ error });
		expect(await createMachineId()).toEqual({ state: "unreadable", file, message: error.details.en });
	});

	it("reports NOT_CREATED as not-created, with the file and the entry's text", async () => {
		const error = new ServiceError(ServiceError.error.machineId.NOT_CREATED, { context: { file } });
		create.mockResolvedValue({ error });
		expect(await createMachineId()).toEqual({ state: "not-created", file, message: error.details.en });
	});

	it("reports UNEXPECTED as not-created, with the file and the error's text", async () => {
		const error = ServiceError.from(new Error("x"));
		create.mockResolvedValue({ error });
		expect(await createMachineId()).toEqual({ state: "not-created", file, message: error.details.en });
	});

	it("takes the file from the resolver, not from the error's context", async () => {
		const error = new ServiceError(ServiceError.error.machineId.BROKEN, { context: { file: "elsewhere" } });
		create.mockResolvedValue({ error });
		const report = await createMachineId();
		expect(report).toMatchObject({ state: "broken", file });
	});
});
