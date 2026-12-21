import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, realpath, symlink, writeFile, rm } from "node:fs/promises";
import { isAbsolute, join, parse, relative } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import state from "@/state/index.js";
import read from "./index.js";

let tempDir: string;

beforeEach(async () => {
	tempDir = await mkdtemp(join(tmpdir(), "aide-read-"));
});

afterEach(async () => {
	await rm(tempDir, { recursive: true, force: true });
});

describe("read", () => {
	it("reads file content and classifies type", async () => {
		await writeFile(join(tempDir, "research.aide"), "# Research\n\nSome findings.");

		const result = await read(tempDir, "research.aide");

		expect(result.content).toContain("# Research");
		expect(result.type).toBe("research");
	});

	it("finds sibling .aide files", async () => {
		await writeFile(join(tempDir, "intent.aide"), "Intent spec");
		await writeFile(join(tempDir, "research.aide"), "Research spec");

		const result = await read(tempDir, "intent.aide");

		expect(result.siblings).toHaveLength(1);
		expect(result.siblings[0].type).toBe("research");
	});

	it("extracts wikilinks", async () => {
		await writeFile(
			join(tempDir, ".aide"),
			"See [[coding-playbook/workflow/spec-documents]] for details.",
		);

		const result = await read(tempDir, ".aide");

		expect(result.links).toContain("[[coding-playbook/workflow/spec-documents]]");
	});

	it("extracts relative paths", async () => {
		await writeFile(join(tempDir, ".aide"), "Check ./helpers/index.ts and ../shared/utils.ts");

		const result = await read(tempDir, ".aide");

		expect(result.links).toContain("./helpers/index.ts");
		expect(result.links).toContain("../shared/utils.ts");
	});

	it("extracts URLs", async () => {
		await writeFile(join(tempDir, ".aide"), "Reference: https://example.com/docs");

		const result = await read(tempDir, ".aide");

		expect(result.links).toContain("https://example.com/docs");
	});

	it("returns error content for missing file", async () => {
		const result = await read(tempDir, "nonexistent.aide");

		expect(result.content).toContain("Path not found");
		expect(result.links).toHaveLength(0);
	});

	it("deduplicates links", async () => {
		await writeFile(
			join(tempDir, ".aide"),
			"See [[link]] and [[link]] again.",
		);

		const result = await read(tempDir, ".aide");

		expect(result.links.filter((l) => l === "[[link]]")).toHaveLength(1);
	});
});

describe("read — outside the project", () => {
	let outsideDir: string;
	let otherDir: string;

	beforeEach(async () => {
		outsideDir = await realpath(await mkdtemp(join(tmpdir(), "aide-read-outside-")));
		otherDir = `${outsideDir}-other`;
		await mkdir(join(outsideDir, "x"), { recursive: true });
		await mkdir(join(otherDir, "x"), { recursive: true });
		await writeFile(join(outsideDir, "x", ".aide"), "# Outside\n\nSee [[outside-link]].");
		await writeFile(join(outsideDir, "x", "research.aide"), "Research");
		await writeFile(join(otherDir, "x", ".aide"), "SECRET text");
		state.set("readAccess.allowed", { [outsideDir]: { label: "Suite", reason: "system-root" } });
	});

	afterEach(async () => {
		state.set("readAccess.allowed", {});
		await rm(outsideDir, { recursive: true, force: true });
		await rm(otherDir, { recursive: true, force: true });
	});

	it("reads an absolute path inside an allowed folder, naming siblings by absolute / paths", async () => {
		const result = await read(tempDir, join(outsideDir, "x", ".aide"));

		expect(result.content).toBe("# Outside\n\nSee [[outside-link]].");
		expect(result.type).toBe("intent");
		expect(result.links).toContain("[[outside-link]]");
		expect(result.siblings).toHaveLength(1);
		const sibling = result.siblings[0];
		expect(sibling.type).toBe("research");
		expect(sibling.relativePath).toBe(join(outsideDir, "x", "research.aide").split("\\").join("/"));
		expect(sibling.relativePath).not.toContain("..");
		expect(sibling.relativePath).not.toContain("\\");
		expect(isAbsolute(sibling.relativePath)).toBe(true);
	});

	it("reads a relative path that climbs out of the project into an allowed folder", async () => {
		const climb = relative(tempDir, join(outsideDir, "x", ".aide"));

		const result = await read(tempDir, climb);

		expect(result.content).toBe("# Outside\n\nSee [[outside-link]].");
		expect(result.siblings.map((s) => s.relativePath)).toEqual([join(outsideDir, "x", "research.aide").split("\\").join("/")]);
	});

	it("refuses an outside path that no allowed folder holds, without reading it", async () => {
		state.set("readAccess.allowed", {});
		const path = join(outsideDir, "x", ".aide");

		const result = await read(tempDir, path);

		expect(result.content).toBe(
			`Not allowed: ${path} is outside this project, and no folder this session allowed holds it. If the work needs it, allow its folder with aide_allow_path_read first.`,
		);
		expect(result.content).not.toContain("# Outside");
		expect(result.siblings).toEqual([]);
		expect(result.links).toEqual([]);
	});

	it("refuses a folder that only shares the allowed folder's name prefix", async () => {
		const result = await read(tempDir, join(otherDir, "x", ".aide"));

		expect(result.content).toMatch(/^Not allowed: /);
		expect(result.content).not.toContain("SECRET");
		expect(result.siblings).toEqual([]);
		expect(result.links).toEqual([]);
	});

	it("answers a missing file in an allowed folder as not found", async () => {
		const path = join(outsideDir, "x", "gone.aide");

		const result = await read(tempDir, path);

		expect(result.content).toBe(`Path not found: ${path}`);
		expect(result.siblings).toEqual([]);
		expect(result.links).toEqual([]);
	});

	it("answers a missing file under a missing folder inside an allowed folder as not found", async () => {
		const path = join(outsideDir, "no-such", "a.aide");

		const result = await read(tempDir, path);

		expect(result.content).toBe(`Path not found: ${path}`);
		expect(result.siblings).toEqual([]);
		expect(result.links).toEqual([]);
	});

	const refusal = (path: string) =>
		`Not allowed: ${path} is outside this project, and no folder this session allowed holds it. If the work needs it, allow its folder with aide_allow_path_read first.`;

	describe("a missing path that no allowed folder holds is refused, not answered as not found", () => {
		it.each([
			["a missing file in a folder no allow holds", () => join(otherDir, "x", "gone.aide")],
			["a missing file under a missing folder no allow holds", () => join(otherDir, "no-such-folder", "a.aide")],
			["a relative path that climbs out of the project to such a place", () => relative(tempDir, join(otherDir, "no-such-folder", "a.aide"))],
			["a file under a missing folder directly below the filesystem root", () => join(parse(tempDir).root, `nonexistent-aide-${randomUUID()}`, "a.aide")],
		])("%s", async (_name, makePath) => {
			const path = makePath();

			const result = await read(tempDir, path);

			expect(result.content).toBe(refusal(path));
			expect(result.siblings).toEqual([]);
			expect(result.links).toEqual([]);
		});

		it.skipIf(process.platform !== "win32")("a file under a drive root that does not exist", async () => {
			const letter = "ZYXWVUTSRQPONMLKJIHGFED".split("").find((l) => !existsSync(`${l}:\\`));
			const path = `${letter}:\\nonexistent-aide\\a.aide`;

			const result = await read(tempDir, path);

			expect(result.content).toBe(refusal(path));
			expect(result.siblings).toEqual([]);
			expect(result.links).toEqual([]);
		});
	});

	describe("a directory link inside an allowed folder that points outside it", () => {
		beforeEach(async () => {
			await symlink(otherDir, join(outsideDir, "escape"), process.platform === "win32" ? "junction" : "dir");
		});

		it.each([
			["a missing file below it", "gone.aide"],
			["an existing file below it", join("x", ".aide")],
		])("refuses %s", async (_name, below) => {
			const path = join(outsideDir, "escape", below);

			const result = await read(tempDir, path);

			expect(result.content).toBe(refusal(path));
			expect(result.content).not.toContain("SECRET");
			expect(result.siblings).toEqual([]);
			expect(result.links).toEqual([]);
		});
	});

	it("reads an inside absolute path with siblings relative to the root", async () => {
		await writeFile(join(tempDir, "intent.aide"), "Intent spec");
		await writeFile(join(tempDir, "research.aide"), "Research spec");

		const result = await read(tempDir, join(tempDir, "intent.aide"));

		expect(result.content).toBe("Intent spec");
		expect(result.siblings.map((s) => s.relativePath)).toEqual(["research.aide"]);
	});
});
