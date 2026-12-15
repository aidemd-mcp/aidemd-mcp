import { mkdtemp, mkdir, rm, symlink, writeFile, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import type { AllowedFolder } from "@/types/readAccess/index.js";

const entry: AllowedFolder = { label: "Brain", reason: "system-root" };

let temp: string;
let allowedFolder: string;
let find: typeof import("./index.js").default;
let state: typeof import("@/state/index.js").default;

/** Loads fresh find and state modules per test, so no test sees another test's writes. */
beforeEach(async () => {
	vi.resetModules();
	temp = await realpath(await mkdtemp(join(tmpdir(), "find-")));
	allowedFolder = join(temp, "brain");
	await mkdir(join(allowedFolder, "nested", "deep"), { recursive: true });
	await writeFile(join(allowedFolder, "note.md"), "x");
	find = (await import("./index.js")).default;
	state = (await import("@/state/index.js")).default;
	state.set("readAccess.allowed", { [allowedFolder]: entry });
});

afterEach(async () => {
	await rm(temp, { recursive: true, force: true });
});

/** A directory link: a junction on Windows (needs no privilege), a symlink elsewhere. */
async function link(target: string, at: string): Promise<void> {
	await symlink(target, at, process.platform === "win32" ? "junction" : "dir");
}

describe("find", () => {
	it("allows a file inside an allowed folder, naming the folder and its entry", async () => {
		const { data, error } = await find({ path: join(allowedFolder, "note.md") });
		expect(error).toBeUndefined();
		expect(data).toEqual({ allowed: true, folder: allowedFolder, entry });
	});

	it("allows a nested folder inside an allowed folder", async () => {
		const { data } = await find({ path: join(allowedFolder, "nested", "deep") });
		expect(data).toEqual({ allowed: true, folder: allowedFolder, entry });
	});

	it("allows the allowed folder itself", async () => {
		const { data } = await find({ path: allowedFolder });
		expect(data).toEqual({ allowed: true, folder: allowedFolder, entry });
	});

	it("does not allow a sibling whose name starts with the allowed folder's name", async () => {
		const sibling = join(temp, "brain-md");
		await mkdir(sibling);
		expect((await find({ path: sibling })).data).toEqual({ allowed: false });
	});

	it("does not allow a path with .. steps that leaves the allowed folder", async () => {
		await mkdir(join(temp, "other"));
		const { data } = await find({ path: join(allowedFolder, "nested", "..", "..", "other") });
		expect(data).toEqual({ allowed: false });
	});

	it("does not allow a link inside the allowed folder that points outside it", async () => {
		const outside = join(temp, "outside");
		await mkdir(outside);
		await link(outside, join(allowedFolder, "escape"));
		expect((await find({ path: join(allowedFolder, "escape") })).data).toEqual({ allowed: false });
	});

	it("allows a link outside the allowed folder that points into it", async () => {
		await link(join(allowedFolder, "nested"), join(temp, "door"));
		const { data } = await find({ path: join(temp, "door", "deep") });
		expect(data).toEqual({ allowed: true, folder: allowedFolder, entry });
	});

	it("does not allow a path that does not exist", async () => {
		expect((await find({ path: join(allowedFolder, "missing.md") })).data).toEqual({ allowed: false });
	});

	it("does not allow anything when nothing is allowed", async () => {
		state.set("readAccess.allowed", {});
		expect((await find({ path: join(allowedFolder, "note.md") })).data).toEqual({ allowed: false });
	});

	it("returns an error rather than throwing when the filesystem fails unexpectedly", async () => {
		const { data, error } = await find({ path: join(allowedFolder, "bad\0name") });
		expect(data).toBeUndefined();
		expect(error).toBeDefined();
	});
});
