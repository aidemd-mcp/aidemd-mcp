import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import locateSelf from "./index.js";

const platform = process.platform;
let base: string;

/** Lays out `<folder>/node_modules/<name>/` with a manifest naming `bin` and the given files; returns the package folder. */
async function installPackage({ folder, name = "@aidemd-mcp/aidemd-mcp", bin = "dist/index.js", files = ["dist/index.js"] }: { folder: string; name?: string; bin?: string; files?: string[] }): Promise<string> {
	const packageDir = join(folder, "node_modules", ...name.split("/"));
	await mkdir(packageDir, { recursive: true });
	await writeFile(join(packageDir, "package.json"), JSON.stringify({ bin: { "aidemd-mcp": bin } }));
	for (const file of files) {
		await mkdir(join(packageDir, file, ".."), { recursive: true });
		await writeFile(join(packageDir, file), "");
	}
	return packageDir;
}

beforeEach(async () => {
	base = await realpath(await mkdtemp(join(tmpdir(), "aide-locate-self-")));
});

afterEach(async () => {
	await rm(base, { recursive: true, force: true });
});

describe("locateSelf", () => {
	it("returns the entry for a global layout whose package bin is the running file", async () => {
		const packageDir = await installPackage({ folder: join(base, "lib") });
		const entryPath = join(packageDir, "dist", "index.js");

		await expect(locateSelf({ entryPath, platform })).resolves.toBe(entryPath.replace(/\\/g, "/"));
	});

	it("is null for an npx launch", async () => {
		const packageDir = await installPackage({ folder: join(base, "_npx", "abc") });

		await expect(locateSelf({ entryPath: join(packageDir, "dist", "index.js"), platform })).resolves.toBeNull();
	});

	it("is null for a project-local install (a package.json above node_modules)", async () => {
		const folder = join(base, "project");
		const packageDir = await installPackage({ folder });
		await writeFile(join(folder, "package.json"), "{}");

		await expect(locateSelf({ entryPath: join(packageDir, "dist", "index.js"), platform })).resolves.toBeNull();
	});

	it("is null for a source checkout (no node_modules above the entry)", async () => {
		const entryPath = join(base, "checkout", "dist", "index.js");
		await mkdir(join(base, "checkout", "dist"), { recursive: true });
		await writeFile(entryPath, "");

		await expect(locateSelf({ entryPath, platform })).resolves.toBeNull();
	});

	it("is null when the entry belongs to a different package", async () => {
		const packageDir = await installPackage({ folder: join(base, "lib"), name: "some-other-package" });

		await expect(locateSelf({ entryPath: join(packageDir, "dist", "index.js"), platform })).resolves.toBeNull();
	});

	it("is null when the entry is not the package's own bin", async () => {
		const packageDir = await installPackage({ folder: join(base, "lib"), files: ["dist/index.js", "dist/other.js"] });

		await expect(locateSelf({ entryPath: join(packageDir, "dist", "other.js"), platform })).resolves.toBeNull();
	});

	it("is null when the entry does not exist", async () => {
		await expect(locateSelf({ entryPath: join(base, "missing", "index.js"), platform })).resolves.toBeNull();
	});

	it("is null when the entry path is empty", async () => {
		await expect(locateSelf({ entryPath: "", platform })).resolves.toBeNull();
	});

	it("is null when the path contains a double quote", async () => {
		// A quote in a file name is not creatable on Windows, so the case only runs
		// where the platform allows it.
		const folder = join(base, 'q"uote');
		try {
			await mkdir(folder, { recursive: true });
		} catch {
			return;
		}
		const packageDir = await installPackage({ folder });

		await expect(locateSelf({ entryPath: join(packageDir, "dist", "index.js"), platform })).resolves.toBeNull();
	});
});
