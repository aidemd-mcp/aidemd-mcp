import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockReadProcessTable } = vi.hoisted(() => ({ mockReadProcessTable: vi.fn() }));

// Passes through to the real table read unless a test overrides it once.
vi.mock("./readProcessTable/index.js", async (importOriginal) => {
	const original = await importOriginal<typeof import("./readProcessTable/index.js")>();
	mockReadProcessTable.mockImplementation(original.default);
	return { default: mockReadProcessTable };
});

import findAncestorPids from "./index.js";

beforeEach(() => {
	mockReadProcessTable.mockClear();
});

describe("findAncestorPids", () => {
	it("walks the table the read returned, nearest first", async () => {
		mockReadProcessTable.mockResolvedValueOnce(new Map([[10, 9], [9, 8], [8, 0]]));

		expect(await findAncestorPids({ pid: 10, platform: "win32" })).toEqual([9, 8]);
		expect(mockReadProcessTable).toHaveBeenCalledWith({ platform: "win32" });
	});

	it("returns [] when the table cannot be read", async () => {
		mockReadProcessTable.mockResolvedValueOnce(null);

		expect(await findAncestorPids({ pid: 10, platform: "win32" })).toEqual([]);
	});

	// The one real table read of the suite: windowless (windowsHide), one process listing.
	it("on this machine returns this process's parent first", async () => {
		const ancestors = await findAncestorPids({ pid: process.pid, platform: process.platform });

		expect(ancestors[0]).toBe(process.ppid);
	}, 20000);
});
