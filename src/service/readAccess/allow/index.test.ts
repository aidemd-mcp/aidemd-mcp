import { mkdtemp, mkdir, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, parse } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AllowedFolder } from "@/types/readAccess/index.js";

// The recorder writes per-user storage, so the test stands in for it.
const { record } = vi.hoisted(() => ({ record: vi.fn() }));
vi.mock("@/service/session/records/record/allow/index.js", () => ({ default: record }));

let temp: string;
let projectRoot: string;
let outside: string;
let allow: typeof import("./index.js").default;
let find: typeof import("../find/index.js").default;
let state: typeof import("@/state/index.js").default;
let ServiceError: typeof import("@/error/index.js").default;

/** Loads fresh modules per test, so no test sees another test's allowed folders. */
beforeEach(async () => {
	vi.resetModules();
	record.mockReset();
	record.mockResolvedValue({ logged: "written", delivered: true });
	temp = await realpath(await mkdtemp(join(tmpdir(), "allow-")));
	projectRoot = join(temp, "project");
	outside = join(temp, "outside");
	await mkdir(projectRoot);
	await mkdir(join(projectRoot, "docs"));
	await mkdir(outside);
	allow = (await import("./index.js")).default;
	find = (await import("../find/index.js")).default;
	state = (await import("@/state/index.js")).default;
	ServiceError = (await import("@/error/index.js")).default;
});

afterEach(async () => {
	await rm(temp, { recursive: true, force: true });
});

/** Creates a folder under the outside area and returns its path. */
async function makeFolder(...segments: string[]): Promise<string> {
	const folder = join(outside, ...segments);
	await mkdir(folder, { recursive: true });
	return folder;
}

/** Marks the state as holding these folders, bypassing the service. */
function seed(folders: Record<string, AllowedFolder>): void {
	state.set("readAccess.allowed", folders);
}

describe("allow: kept allows", () => {
	it.each([
		["system-root", undefined],
		["system-component", "a component"],
		["contract", undefined],
		["user-request", "read my notes please"],
	])("keeps an outside folder allowed for %s and records it once", async (reason, details) => {
		const folder = await makeFolder("brain");
		const { data, error } = await allow({ projectRoot, path: folder, label: "Brain", reason, details });

		expect(error).toBeUndefined();
		expect(data).toEqual({ outcome: "allowed", folder, replaced: false, absorbed: [] });
		expect(state.get("readAccess.allowed")).toEqual({
			[folder]: { label: "Brain", reason, ...(details === undefined ? {} : { details }) },
		});
		expect(record).toHaveBeenCalledTimes(1);
		expect(record).toHaveBeenCalledWith({
			projectRoot,
			folder,
			label: "Brain",
			reason,
			...(details === undefined ? {} : { details }),
		});
	});

	it("leaves details out of the recorder call when none were given", async () => {
		const folder = await makeFolder("brain");
		await allow({ projectRoot, path: folder, label: "Brain", reason: "contract" });
		expect("details" in record.mock.calls[0][0]).toBe(false);
	});

	it("resolves a relative path against the project root", async () => {
		const folder = await makeFolder("brain");
		const { data } = await allow({ projectRoot, path: "../outside/brain", label: "Brain", reason: "contract" });
		expect(data).toEqual({ outcome: "allowed", folder, replaced: false, absorbed: [] });
	});

	it("allows the same folder again by replacing its entry, recording again", async () => {
		const folder = await makeFolder("brain");
		await allow({ projectRoot, path: folder, label: "Brain", reason: "contract" });
		const { data } = await allow({ projectRoot, path: folder, label: "Brain v2", reason: "system-root" });

		expect(data).toEqual({ outcome: "allowed", folder, replaced: true, absorbed: [] });
		expect(state.get("readAccess.allowed")).toEqual({ [folder]: { label: "Brain v2", reason: "system-root" } });
		expect(record).toHaveBeenCalledTimes(2);
	});

	it("answers already-allowed for a folder inside an allowed one, recording and keeping nothing", async () => {
		const parent = await makeFolder("brain");
		const child = await makeFolder("brain", "notes");
		await allow({ projectRoot, path: parent, label: "Brain", reason: "contract" });
		record.mockClear();

		const { data } = await allow({ projectRoot, path: child, label: "Notes", reason: "contract" });

		expect(data).toEqual({ outcome: "already-allowed", folder: child, parent });
		expect(record).not.toHaveBeenCalled();
		expect(Object.keys(state.get("readAccess.allowed"))).toEqual([parent]);
	});

	it("keeps one entry when the parent of two allowed folders is allowed, naming both as absorbed", async () => {
		const parent = await makeFolder("brain");
		const a = await makeFolder("brain", "a");
		const b = await makeFolder("brain", "b");
		seed({ [a]: { label: "A", reason: "contract" }, [b]: { label: "B", reason: "contract" } });

		const { data } = await allow({ projectRoot, path: parent, label: "Brain", reason: "system-root" });

		expect(data).toMatchObject({ outcome: "allowed", folder: parent, replaced: false });
		expect(data).toHaveProperty("absorbed");
		expect((data as { absorbed: string[] }).absorbed.sort()).toEqual([a, b].sort());
		expect(state.get("readAccess.allowed")).toEqual({ [parent]: { label: "Brain", reason: "system-root" } });
	});

	it("keeps a folder whose name holds dots whole, and find then allows a path inside it", async () => {
		const folder = await makeFolder("my.brain.v2");
		await writeFile(join(folder, "note.md"), "x");
		await allow({ projectRoot, path: folder, label: "Dotted", reason: "contract" });

		expect(Object.keys(state.get("readAccess.allowed"))).toEqual([folder]);
		const { data } = await find({ path: join(folder, "note.md") });
		expect(data).toMatchObject({ allowed: true, folder });
	});

	it("makes find answer allowed for a path inside the allowed folder (one gate)", async () => {
		const folder = await makeFolder("brain", "deep");
		await writeFile(join(folder, "note.md"), "x");
		await allow({ projectRoot, path: join(outside, "brain"), label: "Brain", reason: "contract" });
		const { data } = await find({ path: join(folder, "note.md") });
		expect(data).toMatchObject({ allowed: true, folder: join(outside, "brain") });
	});

	it.each([
		["parent first", false],
		["child first", true],
	])("ends with exactly one entry when a parent and its child are allowed together (%s)", async (_name, childFirst) => {
		const parent = await makeFolder("brain");
		const child = await makeFolder("brain", "notes");
		const calls = [
			() => allow({ projectRoot, path: parent, label: "Brain", reason: "contract" }),
			() => allow({ projectRoot, path: child, label: "Notes", reason: "contract" }),
		];
		if (childFirst) calls.reverse();
		await Promise.all(calls.map((call) => call()));

		expect(Object.keys(state.get("readAccess.allowed"))).toEqual([parent]);
	});
});

describe("allow: refusals", () => {
	/** Asserts a refusal: its code and text come from the entry, its context holds the inputs as given, and nothing was recorded or kept. */
	async function expectRefused(
		input: { path: string; label: string; reason: string; details?: string },
		entry: { code: string; details: unknown },
		extra: Record<string, unknown> = {},
	): Promise<void> {
		const { data, error } = await allow({ projectRoot, ...input });
		expect(data).toBeUndefined();
		expect(error?.code).toBe(entry.code);
		expect(error?.details).toEqual(entry.details);
		expect(error?.context).toEqual({ projectRoot, path: input.path, label: input.label, reason: input.reason, ...extra });
		expect(record).not.toHaveBeenCalled();
		expect(state.get("readAccess.allowed")).toEqual({});
	}

	it("refuses an unknown reason", async () => {
		const folder = await makeFolder("brain");
		await expectRefused(
			{ path: folder, label: "Brain", reason: "because" },
			ServiceError.error.readAccess.UNKNOWN_REASON,
		);
	});

	it("refuses a user-request without details, and never puts details in the context", async () => {
		const folder = await makeFolder("brain");
		await expectRefused(
			{ path: folder, label: "Brain", reason: "user-request", details: "   " },
			ServiceError.error.readAccess.MISSING_DETAILS,
		);
	});

	it("refuses a missing path", async () => {
		await expectRefused(
			{ path: join(outside, "nope"), label: "Nope", reason: "contract" },
			ServiceError.error.readAccess.NOT_A_FOLDER,
		);
	});

	it("refuses a file", async () => {
		const file = join(outside, "file.txt");
		await writeFile(file, "x");
		await expectRefused({ path: file, label: "File", reason: "contract" }, ServiceError.error.readAccess.NOT_A_FOLDER);
	});

	it("refuses a folder inside the project", async () => {
		await expectRefused(
			{ path: join(projectRoot, "docs"), label: "Docs", reason: "contract" },
			ServiceError.error.readAccess.INSIDE_PROJECT,
		);
	});

	it("refuses the project root itself", async () => {
		await expectRefused({ path: projectRoot, label: "Me", reason: "contract" }, ServiceError.error.readAccess.INSIDE_PROJECT);
	});

	it.each([
		["the project's parent", () => temp],
		["its grandparent", () => dirname(temp)],
		["the filesystem root", () => parse(temp).root],
	])("refuses %s", async (_name, pick) => {
		await expectRefused(
			{ path: pick(), label: "Up", reason: "contract" },
			ServiceError.error.readAccess.CONTAINS_PROJECT,
		);
	});

	it.each(["write-failed", "not-started", "invalid"])(
		"refuses with NOT_RECORDED when the recorder answers %s, keeping nothing",
		async (logged) => {
			record.mockResolvedValue({ logged, delivered: false });
			const folder = await makeFolder("brain");
			const input = { path: folder, label: "Brain", reason: "contract" };
			const { data, error } = await allow({ projectRoot, ...input });

			expect(data).toBeUndefined();
			expect(error?.code).toBe(ServiceError.error.readAccess.NOT_RECORDED.code);
			expect(error?.details).toEqual(ServiceError.error.readAccess.NOT_RECORDED.details);
			expect(error?.context).toEqual({ projectRoot, ...input, logged });
			expect(state.get("readAccess.allowed")).toEqual({});
		},
	);

	it("returns UNEXPECTED, keeping nothing, when the recorder throws", async () => {
		record.mockRejectedValue(new Error("disk gone"));
		const folder = await makeFolder("brain");
		const { data, error } = await allow({ projectRoot, path: folder, label: "Brain", reason: "contract" });

		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.UNEXPECTED.code);
		expect(state.get("readAccess.allowed")).toEqual({});
	});

	it("does not stop a later allow after a refused one", async () => {
		const folder = await makeFolder("brain");
		await allow({ projectRoot, path: join(outside, "nope"), label: "Nope", reason: "contract" });
		const { data } = await allow({ projectRoot, path: folder, label: "Brain", reason: "contract" });
		expect(data).toMatchObject({ outcome: "allowed", folder });
	});
});

describe("the module's source", () => {
	it("never builds a state path from a folder", async () => {
		const root = join(import.meta.dirname, "..");
		const files = (await readdir(root, { recursive: true })).filter(
			(name) => name.endsWith(".ts") && !name.endsWith(".test.ts"),
		);
		expect(files.length).toBeGreaterThan(0);
		for (const name of files) {
			const text = await readFile(join(root, name), "utf8");
			expect(text, name).not.toMatch(/`readAccess\.allowed\./);
		}
	});
});
