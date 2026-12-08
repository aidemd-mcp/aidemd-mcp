import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../resolveGlobalInstall/index.js", () => ({ default: vi.fn() }));

import resolveGlobalInstall from "../resolveGlobalInstall/index.js";
import shareGlobalInstall from "./index.js";

const mockResolve = resolveGlobalInstall as ReturnType<typeof vi.fn>;

beforeEach(() => {
	vi.clearAllMocks();
	mockResolve.mockImplementation(async () => ({ state: "installed", entry: "/e" }));
});

describe("shareGlobalInstall", () => {
	it("resolves nothing until the reader is used", () => {
		shareGlobalInstall();

		expect(mockResolve).not.toHaveBeenCalled();
	});

	it("resolves once and returns the same answer for two uses of one reader", async () => {
		const read = shareGlobalInstall();

		const first = await read();
		const second = await read();

		expect(mockResolve).toHaveBeenCalledTimes(1);
		expect(second).toBe(first);
	});

	it("resolves again for a second reader", async () => {
		await shareGlobalInstall()();
		await shareGlobalInstall()();

		expect(mockResolve).toHaveBeenCalledTimes(2);
	});
});
