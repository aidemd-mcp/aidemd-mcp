import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs")>();
	return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

import { readFileSync } from "node:fs";
import readInstalledVersion from "./index.js";

const mockReadFileSync = readFileSync as ReturnType<typeof vi.fn>;
const actualReadFileSync = (await vi.importActual<typeof import("node:fs")>("node:fs")).readFileSync;

describe("readInstalledVersion", () => {
	beforeEach(() => {
		mockReadFileSync.mockReset();
		mockReadFileSync.mockImplementation(actualReadFileSync);
	});

	it("returns the repo's package.json version when run from source", () => {
		const pkg = JSON.parse(actualReadFileSync("package.json", "utf-8")) as { version: string };
		expect(readInstalledVersion()).toBe(pkg.version);
	});

	it("reads fresh on every call, so a changed file gives a changed answer", () => {
		mockReadFileSync.mockReturnValueOnce(JSON.stringify({ version: "1.0.0" }));
		mockReadFileSync.mockReturnValueOnce(JSON.stringify({ version: "2.0.0" }));
		expect(readInstalledVersion()).toBe("1.0.0");
		expect(readInstalledVersion()).toBe("2.0.0");
	});

	it("returns null when the read fails", () => {
		mockReadFileSync.mockImplementation(() => {
			throw new Error("ENOENT");
		});
		expect(readInstalledVersion()).toBeNull();
	});

	it("returns null when package.json is not valid JSON", () => {
		mockReadFileSync.mockReturnValue("{ not json");
		expect(readInstalledVersion()).toBeNull();
	});

	it("returns null when package.json has no version", () => {
		mockReadFileSync.mockReturnValue(JSON.stringify({ name: "x" }));
		expect(readInstalledVersion()).toBeNull();
	});

	it("returns null when the version is not a string", () => {
		mockReadFileSync.mockReturnValue(JSON.stringify({ version: 2 }));
		expect(readInstalledVersion()).toBeNull();
	});

	it("resolves the same file as readPackageVersion", async () => {
		mockReadFileSync.mockImplementation(actualReadFileSync);
		vi.resetModules();
		const { default: readPackageVersion } = await import("@/util/readPackageVersion/index.js");
		expect(readInstalledVersion()).toBe(readPackageVersion());
	});
});
