import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import aidePackage from "../aidePackage/index.js";
import inspectGlobalRoot from "./index.js";

let root: string;

async function installPackage({ name, manifest = { bin: { "aidemd-mcp": "dist/index.js" } }, files = ["dist/index.js"] }: { name: string; manifest?: unknown; files?: string[] }): Promise<string> {
	const packageDir = join(root, name);
	await mkdir(packageDir, { recursive: true });
	await writeFile(join(packageDir, "package.json"), JSON.stringify(manifest));
	for (const file of files) {
		await mkdir(join(packageDir, file, ".."), { recursive: true });
		await writeFile(join(packageDir, file), "");
	}
	return packageDir;
}

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "aide-global-root-"));
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

describe("inspectGlobalRoot", () => {
	it("is installed with the forward-slash bin entry when the package is present", async () => {
		const packageDir = await installPackage({ name: aidePackage.name });

		await expect(inspectGlobalRoot({ root })).resolves.toEqual({
			state: "installed",
			entry: join(packageDir, "dist", "index.js").replace(/\\/g, "/"),
		});
	});

	it("reads the entry from bin, never a hardcoded dist/index.js", async () => {
		const packageDir = await installPackage({ name: aidePackage.name, manifest: { bin: "build/main.js" }, files: ["build/main.js"] });

		await expect(inspectGlobalRoot({ root })).resolves.toEqual({
			state: "installed",
			entry: join(packageDir, "build", "main.js").replace(/\\/g, "/"),
		});
	});

	it("is missing with the plain command and the root when the package is absent", async () => {
		await expect(inspectGlobalRoot({ root })).resolves.toEqual({ state: "missing", root, installCommand: aidePackage.installCommand });
	});

	it.each(aidePackage.formerNames)("is missing with the force command and the former name when only %s is installed", async (formerName) => {
		await installPackage({ name: formerName });

		await expect(inspectGlobalRoot({ root })).resolves.toEqual({
			state: "missing",
			root,
			installCommand: aidePackage.forceInstallCommand,
			formerName,
		});
	});

	it("names the first former package in list order when several are installed", async () => {
		await installPackage({ name: aidePackage.formerNames[1] });
		await installPackage({ name: aidePackage.formerNames[0] });

		await expect(inspectGlobalRoot({ root })).resolves.toMatchObject({ formerName: aidePackage.formerNames[0] });
	});

	it("is installed when both the current and a former package are present", async () => {
		await installPackage({ name: aidePackage.name });
		await installPackage({ name: aidePackage.formerNames[0]! });

		await expect(inspectGlobalRoot({ root })).resolves.toMatchObject({ state: "installed" });
	});

	it.each([
		["the manifest has no bin", { name: aidePackage.name }, ["dist/index.js"]],
		["the bin record lacks the aidemd-mcp command", { bin: { other: "dist/index.js" } }, ["dist/index.js"]],
		["the bin file is missing", { bin: { "aidemd-mcp": "dist/index.js" } }, []],
	])("is missing (a broken install the command repairs) when %s", async (_label, manifest, files) => {
		await installPackage({ name: aidePackage.name, manifest, files });

		await expect(inspectGlobalRoot({ root })).resolves.toEqual({ state: "missing", root, installCommand: aidePackage.installCommand });
	});

	it("is missing when the manifest is not JSON", async () => {
		const packageDir = join(root, aidePackage.name);
		await mkdir(packageDir, { recursive: true });
		await writeFile(join(packageDir, "package.json"), "not json");

		await expect(inspectGlobalRoot({ root })).resolves.toMatchObject({ state: "missing" });
	});

	it("is unchecked when the entry's path contains a double quote", async () => {
		// A quote in a file name is not creatable on Windows, so the case only runs
		// where the platform allows it.
		const quoted = join(root, 'q"uote');
		try {
			await mkdir(quoted, { recursive: true });
		} catch {
			return;
		}
		root = quoted;
		await installPackage({ name: aidePackage.name });

		const answer = await inspectGlobalRoot({ root });

		expect(answer.state).toBe("unchecked");
	});
});
