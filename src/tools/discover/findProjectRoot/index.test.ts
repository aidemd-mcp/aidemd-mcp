import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import findProjectRoot from "./index.js";

let outer: string;
let folder: string;

beforeEach(async () => {
	outer = await realpath(await mkdtemp(join(tmpdir(), "find-project-root-")));
	folder = join(outer, "allowed");
	await mkdir(folder);
});

afterEach(async () => {
	await rm(outer, { recursive: true, force: true });
});

describe("findProjectRoot", () => {
	it("returns the allowed folder when the target is that folder and it holds .aide", async () => {
		await mkdir(join(folder, ".aide"));

		expect(await findProjectRoot({ folder, target: folder })).toBe(folder);
	});

	it("returns the root of the project a deep target is in", async () => {
		const project = join(folder, "suite", "app");
		const deep = join(project, "src", "tools");
		await mkdir(join(project, ".aide"), { recursive: true });
		await mkdir(deep, { recursive: true });

		expect(await findProjectRoot({ folder, target: deep })).toBe(project);
	});

	it("returns the nearest project when projects nest inside the allowed folder", async () => {
		const outerProject = join(folder, "suite");
		const innerProject = join(outerProject, "app");
		await mkdir(join(outerProject, ".aide"), { recursive: true });
		await mkdir(join(innerProject, ".aide"), { recursive: true });

		expect(await findProjectRoot({ folder, target: join(innerProject) })).toBe(innerProject);
	});

	it("returns the allowed folder when no folder up to it holds .aide", async () => {
		const deep = join(folder, "a", "b");
		await mkdir(deep, { recursive: true });

		expect(await findProjectRoot({ folder, target: deep })).toBe(folder);
	});

	it("never returns an .aide above the allowed folder", async () => {
		await mkdir(join(outer, ".aide"));
		const deep = join(folder, "a");
		await mkdir(deep);

		expect(await findProjectRoot({ folder, target: deep })).toBe(folder);
	});

	it("starts from the parent when the target is a file", async () => {
		const project = join(folder, "app");
		await mkdir(join(project, ".aide"), { recursive: true });
		const file = join(project, "notes.md");
		await writeFile(file, "x");

		expect(await findProjectRoot({ folder, target: file })).toBe(project);
	});

	it("does not count an .aide that is a file", async () => {
		const project = join(folder, "app");
		await mkdir(project);
		await writeFile(join(project, ".aide"), "not a folder");

		expect(await findProjectRoot({ folder, target: project })).toBe(folder);
	});
});
