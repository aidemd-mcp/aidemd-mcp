import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs")>();
	return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

import { readFileSync } from "node:fs";

const mockReadFileSync = readFileSync as ReturnType<typeof vi.fn>;
const actualReadFileSync = (await vi.importActual<typeof import("node:fs")>("node:fs")).readFileSync;

/** Loads a fresh copy of the module so its load-time read runs against the current mock. */
async function loadReadPackageVersion(): Promise<() => string> {
	vi.resetModules();
	const loaded = await import("./index.js");
	return loaded.default;
}

describe("readPackageVersion", () => {
	beforeEach(() => {
		mockReadFileSync.mockReset();
		mockReadFileSync.mockImplementation(actualReadFileSync);
	});

	it("returns the repo's package.json version when run from source", async () => {
		const pkg = JSON.parse(actualReadFileSync("package.json", "utf-8")) as { version: string };
		const readPackageVersion = await loadReadPackageVersion();
		expect(readPackageVersion()).toBe(pkg.version);
	});

	it("keeps the version read at load and reads package.json exactly once", async () => {
		mockReadFileSync.mockReturnValue(JSON.stringify({ version: "1.0.0" }));
		const readPackageVersion = await loadReadPackageVersion();
		const reads = (): number =>
			mockReadFileSync.mock.calls.filter(([path]) => String(path).endsWith("package.json")).length;
		expect(readPackageVersion()).toBe("1.0.0");

		mockReadFileSync.mockReturnValue(JSON.stringify({ version: "2.0.0" }));
		expect(readPackageVersion()).toBe("1.0.0");
		expect(readPackageVersion()).toBe("1.0.0");
		expect(reads()).toBe(1);
	});

	it("returns unknown when the read at load fails", async () => {
		mockReadFileSync.mockImplementation(() => {
			throw new Error("ENOENT");
		});
		const readPackageVersion = await loadReadPackageVersion();
		expect(readPackageVersion()).toBe("unknown");
	});

	it("returns unknown when package.json has no version", async () => {
		mockReadFileSync.mockReturnValue(JSON.stringify({ name: "x" }));
		const readPackageVersion = await loadReadPackageVersion();
		expect(readPackageVersion()).toBe("unknown");
	});

	it("returns unknown when package.json is not valid JSON", async () => {
		mockReadFileSync.mockReturnValue("{ not json");
		const readPackageVersion = await loadReadPackageVersion();
		expect(readPackageVersion()).toBe("unknown");
	});
});
