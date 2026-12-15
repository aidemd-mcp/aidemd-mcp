import { mkdtemp, mkdir, rm, symlink, writeFile, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, parse } from "node:path";
import { afterEach, beforeEach, describe, it, expect } from "vitest";
import locateFolder from "./index.js";

let temp: string;
let project: string;
let outside: string;

/** A real temp tree: `<temp>/parent/project` is the project, `<temp>/parent/sibling` and `<temp>/outside` are outside it. */
beforeEach(async () => {
	temp = await realpath(await mkdtemp(join(tmpdir(), "locate-")));
	project = join(temp, "parent", "project");
	outside = join(temp, "outside");
	await mkdir(join(project, "src", "deep"), { recursive: true });
	await mkdir(join(temp, "parent", "sibling"), { recursive: true });
	await mkdir(outside, { recursive: true });
	await writeFile(join(project, "file.txt"), "x");
});

afterEach(async () => {
	await rm(temp, { recursive: true, force: true });
});

describe("locateFolder", () => {
	it("answers not-a-folder for a missing path", async () => {
		expect(await locateFolder({ projectRoot: project, path: join(temp, "nope") })).toEqual({ kind: "not-a-folder" });
	});

	it("answers not-a-folder when a file stands where a folder is expected", async () => {
		expect(await locateFolder({ projectRoot: project, path: join(project, "file.txt", "inner") })).toEqual({ kind: "not-a-folder" });
	});

	it("answers not-a-folder for a file", async () => {
		expect(await locateFolder({ projectRoot: project, path: join(project, "file.txt") })).toEqual({ kind: "not-a-folder" });
	});

	it("answers inside-project for the project root itself", async () => {
		expect(await locateFolder({ projectRoot: project, path: project })).toEqual({ kind: "inside-project" });
	});

	it("answers inside-project for a folder inside the project", async () => {
		expect(await locateFolder({ projectRoot: project, path: join(project, "src", "deep") })).toEqual({ kind: "inside-project" });
	});

	it("answers folder, with its real target, for a link inside the project pointing outside", async () => {
		const link = join(project, "link");
		await symlink(outside, link, "junction");
		expect(await locateFolder({ projectRoot: project, path: link })).toEqual({ kind: "folder", folder: outside });
	});

	it("answers inside-project for a link outside pointing into the project", async () => {
		const link = join(temp, "into");
		await symlink(join(project, "src"), link, "junction");
		expect(await locateFolder({ projectRoot: project, path: link })).toEqual({ kind: "inside-project" });
	});

	it("answers contains-project for the project's parent", async () => {
		expect(await locateFolder({ projectRoot: project, path: dirname(project) })).toEqual({ kind: "contains-project" });
	});

	it("answers contains-project for the project's grandparent", async () => {
		expect(await locateFolder({ projectRoot: project, path: temp })).toEqual({ kind: "contains-project" });
	});

	it("answers contains-project for the drive or filesystem root", async () => {
		expect(await locateFolder({ projectRoot: project, path: parse(project).root })).toEqual({ kind: "contains-project" });
	});

	it("answers contains-project for a link outside pointing at the project's parent", async () => {
		const link = join(outside, "up");
		await symlink(dirname(project), link, "junction");
		expect(await locateFolder({ projectRoot: project, path: link })).toEqual({ kind: "contains-project" });
	});

	it("resolves a relative path against the project root", async () => {
		expect(await locateFolder({ projectRoot: project, path: join("..", "sibling") })).toEqual({
			kind: "folder",
			folder: join(temp, "parent", "sibling"),
		});
	});

	it("answers folder for an outside folder", async () => {
		expect(await locateFolder({ projectRoot: project, path: outside })).toEqual({ kind: "folder", folder: outside });
	});
});
