import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import resolveBinEntry from "./index.js";

let packageDir: string;
let base: string;

async function installPackage(manifest: unknown, files: string[] = ["dist/index.js"]): Promise<void> {
	await mkdir(packageDir, { recursive: true });
	await writeFile(join(packageDir, "package.json"), JSON.stringify(manifest));
	for (const file of files) {
		await mkdir(join(packageDir, file, ".."), { recursive: true });
		await writeFile(join(packageDir, file), "");
	}
}

beforeEach(async () => {
	base = await mkdtemp(join(tmpdir(), "aide-bin-entry-"));
	packageDir = join(base, "@aidemd-mcp", "aidemd-mcp");
});

afterEach(async () => {
	await rm(base, { recursive: true, force: true });
});

describe("resolveBinEntry", () => {
	it("resolves the bin record's aidemd-mcp entry as a forward-slash absolute path", async () => {
		await installPackage({ bin: { "aidemd-mcp": "dist/index.js" } });

		const entry = await resolveBinEntry({ packageDir });

		expect(entry).toBe(join(packageDir, "dist", "index.js").replace(/\\/g, "/"));
		expect(entry).not.toContain("\\");
	});

	it("resolves a string bin", async () => {
		await installPackage({ bin: "dist/cli.js" }, ["dist/cli.js"]);

		await expect(resolveBinEntry({ packageDir })).resolves.toBe(join(packageDir, "dist", "cli.js").replace(/\\/g, "/"));
	});

	it("reads the entry from bin, never a hardcoded dist/index.js", async () => {
		await installPackage({ bin: { "aidemd-mcp": "build/main.js" } }, ["build/main.js"]);

		await expect(resolveBinEntry({ packageDir })).resolves.toBe(join(packageDir, "build", "main.js").replace(/\\/g, "/"));
	});

	it.each([
		["the package folder is absent", null, []],
		["the manifest has no bin", { name: "@aidemd-mcp/aidemd-mcp" }, ["dist/index.js"]],
		["the bin record lacks the aidemd-mcp command", { bin: { other: "dist/index.js" } }, ["dist/index.js"]],
		["the bin file is missing", { bin: { "aidemd-mcp": "dist/index.js" } }, []],
		["the bin is an empty string", { bin: "" }, []],
	])("is null when %s", async (_label, manifest, files) => {
		if (manifest !== null) await installPackage(manifest, files);

		await expect(resolveBinEntry({ packageDir })).resolves.toBeNull();
	});

	it("is null when the manifest is not JSON", async () => {
		await mkdir(packageDir, { recursive: true });
		await writeFile(join(packageDir, "package.json"), "not json");

		await expect(resolveBinEntry({ packageDir })).resolves.toBeNull();
	});
});
