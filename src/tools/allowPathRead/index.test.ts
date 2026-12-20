import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LABEL_MAX, TEXT_MAX } from "@/service/session/records/shared/limits/index.js";
import reasonMeaning from "./reasonMeaning/index.js";

// The recorder writes per-user storage, so the test stands in for it.
const { record } = vi.hoisted(() => ({ record: vi.fn() }));
vi.mock("@/service/session/records/record/allow/index.js", () => ({ default: record }));

let temp: string;
let projectRoot: string;
let outside: string;
let allowPathRead: typeof import("./index.js").default;
let find: typeof import("@/service/readAccess/find/index.js").default;
let ServiceError: typeof import("@/error/index.js").default;

/** Loads fresh modules per test, so no test sees another test's allowed folders. */
beforeEach(async () => {
	vi.resetModules();
	record.mockReset();
	record.mockResolvedValue({ logged: "written", delivered: true });
	temp = await realpath(await mkdtemp(join(tmpdir(), "allow-path-read-")));
	projectRoot = join(temp, "project");
	outside = join(temp, "outside");
	await mkdir(join(projectRoot, "docs"), { recursive: true });
	await mkdir(outside);
	allowPathRead = (await import("./index.js")).default;
	find = (await import("@/service/readAccess/find/index.js")).default;
	ServiceError = (await import("@/error/index.js")).default;
});

afterEach(async () => {
	await rm(temp, { recursive: true, force: true });
});

/** Creates a folder with one file under the outside area; returns the folder and the file. */
async function makeFolder(...segments: string[]): Promise<{ folder: string; file: string }> {
	const folder = join(outside, ...segments);
	await mkdir(folder, { recursive: true });
	const file = join(folder, "note.md");
	await writeFile(file, "x");
	return { folder, file };
}

/** Says whether the read-access gate lets the file through. */
async function isAllowed(file: string): Promise<boolean> {
	const { data } = await find({ path: file });
	return data?.allowed === true;
}

describe("allowPathRead: allows", () => {
	it.each(Object.keys(reasonMeaning))("allows an outside folder for %s, records the arguments unchanged and opens the gate", async (reason) => {
		const { folder, file } = await makeFolder("brain");
		const details = reason === "user-request" ? "read my notes please" : undefined;
		const reply = await allowPathRead({ root: projectRoot, input: { path: folder, label: "Brain", reason, details } });

		expect(reply.isError).toBe(false);
		expect(reply.text.startsWith(`Allowed: ${folder}.`)).toBe(true);
		expect(record).toHaveBeenCalledTimes(1);
		expect(record).toHaveBeenCalledWith({ projectRoot, folder, label: "Brain", reason, ...(details === undefined ? {} : { details }) });
		expect(await isAllowed(file)).toBe(true);
	});

	it("allows an outside folder with no AIDE files, because it never judges relatedness", async () => {
		const { folder, file } = await makeFolder("unrelated");
		const reply = await allowPathRead({ root: projectRoot, input: { path: folder, label: "Unrelated", reason: "contract" } });
		expect(reply.isError).toBe(false);
		expect(reply.text.startsWith("Allowed:")).toBe(true);
		expect(await isAllowed(file)).toBe(true);
	});

	it("answers already allowed for a folder inside an allowed one, naming the parent", async () => {
		const parent = await makeFolder("brain");
		const child = await makeFolder("brain", "notes");
		await allowPathRead({ root: projectRoot, input: { path: parent.folder, label: "Brain", reason: "contract" } });

		const reply = await allowPathRead({ root: projectRoot, input: { path: child.folder, label: "Notes", reason: "contract" } });

		expect(reply.isError).toBe(false);
		expect(reply.text.startsWith(`Already allowed: ${child.folder} lies inside ${parent.folder}`)).toBe(true);
	});
});

describe("allowPathRead: refusals from the service", () => {
	/** Asserts a refusal: an error carrying the rule's own text, nothing recorded, the file still not allowed. */
	async function expectRefused(input: unknown, file: string, text: string): Promise<void> {
		const reply = await allowPathRead({ root: projectRoot, input });
		expect(reply).toEqual({ text, isError: true });
		expect(record).not.toHaveBeenCalled();
		expect(await isAllowed(file)).toBe(false);
	}

	it("refuses a missing folder", async () => {
		const { file } = await makeFolder("brain");
		await expectRefused({ path: join(outside, "nope"), label: "Nope", reason: "contract" }, file, ServiceError.error.readAccess.NOT_A_FOLDER.details.en);
	});

	it("refuses a folder inside the project", async () => {
		const { file } = await makeFolder("brain");
		await expectRefused({ path: join(projectRoot, "docs"), label: "Docs", reason: "contract" }, file, ServiceError.error.readAccess.INSIDE_PROJECT.details.en);
	});

	it("refuses the project's parent", async () => {
		const { file } = await makeFolder("brain");
		await expectRefused({ path: dirname(projectRoot), label: "Up", reason: "contract" }, file, ServiceError.error.readAccess.CONTAINS_PROJECT.details.en);
	});

	it("refuses an unknown reason", async () => {
		const { folder, file } = await makeFolder("brain");
		await expectRefused({ path: folder, label: "Brain", reason: "because" }, file, ServiceError.error.readAccess.UNKNOWN_REASON.details.en);
	});

	it.each([[undefined], ["   "]])("refuses user-request with details %j", async (details) => {
		const { folder, file } = await makeFolder("brain");
		await expectRefused({ path: folder, label: "Brain", reason: "user-request", details }, file, ServiceError.error.readAccess.MISSING_DETAILS.details.en);
	});

	it("answers NOT_RECORDED when the recorder is not started, and the folder stays closed", async () => {
		record.mockResolvedValue({ logged: "not-started", delivered: false });
		const { folder, file } = await makeFolder("brain");
		const reply = await allowPathRead({ root: projectRoot, input: { path: folder, label: "Brain", reason: "contract" } });
		expect(reply).toEqual({ text: ServiceError.error.readAccess.NOT_RECORDED.details.en, isError: true });
		expect(await isAllowed(file)).toBe(false);
	});
});

describe("allowPathRead: invalid input", () => {
	/** Asserts the input is refused before the service runs, with the issue naming the field. */
	async function expectInvalid(input: unknown, mention: string): Promise<void> {
		const reply = await allowPathRead({ root: projectRoot, input });
		expect(reply.isError).toBe(true);
		expect(reply.text.startsWith("Not allowed: invalid input (")).toBe(true);
		expect(reply.text.endsWith("). Nothing was allowed.")).toBe(true);
		expect(reply.text).toContain(mention);
		expect(record).not.toHaveBeenCalled();
	}

	it("refuses no arguments at all", async () => {
		const reply = await allowPathRead({ root: projectRoot, input: undefined });
		expect(reply.isError).toBe(true);
		expect(reply.text.startsWith("Not allowed: invalid input (")).toBe(true);
		expect(record).not.toHaveBeenCalled();
	});

	it("refuses an empty path", async () => {
		await expectInvalid({ path: "", label: "Brain", reason: "contract" }, "path:");
	});

	it("refuses a missing label", async () => {
		await expectInvalid({ path: outside, reason: "contract" }, "label:");
	});

	it("refuses a label longer than the limit", async () => {
		await expectInvalid({ path: outside, label: "x".repeat(LABEL_MAX + 1), reason: "contract" }, "label:");
	});

	it("refuses details longer than the limit", async () => {
		await expectInvalid({ path: outside, label: "Brain", reason: "user-request", details: "x".repeat(TEXT_MAX + 1) }, "details:");
	});

	it("refuses an unknown key", async () => {
		await expectInvalid({ path: outside, label: "Brain", reason: "contract", extra: true }, "extra");
	});
});
