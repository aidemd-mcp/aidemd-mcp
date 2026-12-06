import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockReaddir, mockReadFile } = vi.hoisted(() => ({
	mockReaddir: vi.fn(),
	mockReadFile: vi.fn(),
}));

vi.mock("node:fs/promises", () => ({ readdir: mockReaddir, readFile: mockReadFile }));

import readProc from "./index.js";

beforeEach(() => {
	vi.clearAllMocks();
});

describe("readProc", () => {
	it("maps every numeric entry to its parent and ignores the others", async () => {
		mockReaddir.mockResolvedValue(["1", "42", "self", "cpuinfo"]);
		mockReadFile.mockImplementation(async (path: string) => {
			if (path === "/proc/1/stat") return "1 (init) S 0 1 1";
			if (path === "/proc/42/stat") return "42 (node) S 1 42 42";
			throw new Error(`unexpected read ${path}`);
		});

		const table = await readProc();

		expect([...table!]).toEqual([[1, 0], [42, 1]]);
	});

	it("leaves out a process that exited before its stat was read", async () => {
		mockReaddir.mockResolvedValue(["1", "2"]);
		mockReadFile.mockImplementation(async (path: string) => {
			if (path === "/proc/1/stat") return "1 (init) S 0 1 1";
			throw Object.assign(new Error("gone"), { code: "ENOENT" });
		});

		expect([...(await readProc())!]).toEqual([[1, 0]]);
	});

	it("returns null when no entry parsed", async () => {
		mockReaddir.mockResolvedValue(["self"]);

		expect(await readProc()).toBeNull();
	});

	it("rejects when /proc cannot be listed", async () => {
		mockReaddir.mockRejectedValue(new Error("EACCES"));

		await expect(readProc()).rejects.toThrow("EACCES");
	});
});
