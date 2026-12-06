import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, platform: vi.fn(() => actual.platform()), homedir: vi.fn(() => actual.homedir()) };
});

import { platform, homedir } from "node:os";
import resolveStatusIndex from "./index.js";
import resolve from "../resolve/index.js";

const mockPlatform = vi.mocked(platform);
const mockHomedir = vi.mocked(homedir);

function useLinux(): void {
	mockPlatform.mockReturnValue("linux");
	mockHomedir.mockReturnValue("/home/me");
	vi.stubEnv("XDG_STATE_HOME", "");
}

beforeEach(() => {
	vi.stubEnv("AIDEMD_HOME", "");
});

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("resolveStatusIndex", () => {
	it("returns <root>/<projectKey>/status-index.json", () => {
		useLinux();
		expect(resolveStatusIndex({ projectKey: "app-3f9a2c" })).toBe(
			"/home/me/.local/state/aidemd/app-3f9a2c/status-index.json",
		);
	});

	it("returns a backslash path on win32", () => {
		mockPlatform.mockReturnValue("win32");
		mockHomedir.mockReturnValue("C:\\Users\\me");
		expect(resolveStatusIndex({ projectKey: "app-3f9a2c" })).toBe(
			"C:\\Users\\me\\.aidemd\\app-3f9a2c\\status-index.json",
		);
	});

	it("lands under the AIDEMD_HOME override, inside the project key folder", () => {
		useLinux();
		vi.stubEnv("AIDEMD_HOME", "/srv/aide");
		expect(resolveStatusIndex({ projectKey: "app-3f9a2c" })).toBe("/srv/aide/app-3f9a2c/status-index.json");
	});

	it("sits directly beside the events and presence folders resolve names for the same project", () => {
		useLinux();
		const { projectKey, folder } = resolve({ projectRoot: "/home/me/code/app" });
		expect(resolveStatusIndex({ projectKey })).toBe(`${folder}/status-index.json`);
	});

	it.each([
		["dot-dot", ".."],
		["a forward slash", "a/b-3f9a2c"],
		["uppercase hex", "x-3F9A2C"],
		["a short hash", "x-3f9a2"],
		["a leading dot", ".hidden-3f9a2c"],
		["a NUL", "x\0y-3f9a2c"],
	])("throws on a project key with %s", (_label, projectKey) => {
		useLinux();
		expect(() => resolveStatusIndex({ projectKey })).toThrow(/Invalid project key/);
	});

	it("creates nothing on disk", () => {
		const home = mkdtempSync(join(tmpdir(), "aide-status-index-"));
		try {
			vi.stubEnv("AIDEMD_HOME", home);
			const path = resolveStatusIndex({ projectKey: "app-3f9a2c" });
			expect(existsSync(join(home, "app-3f9a2c"))).toBe(false);
			expect(existsSync(path)).toBe(false);
		} finally {
			rmSync(home, { recursive: true, force: true });
		}
	});
});
