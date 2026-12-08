import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("./locateSelf/index.js", () => ({ default: vi.fn() }));
vi.mock("./askNpmRoot/index.js", () => ({ default: vi.fn() }));
vi.mock("../inspectGlobalRoot/index.js", () => ({ default: vi.fn() }));

import locateSelf from "./locateSelf/index.js";
import askNpmRoot from "./askNpmRoot/index.js";
import inspectGlobalRoot from "../inspectGlobalRoot/index.js";
import resolveGlobalInstall from "./index.js";

const mockLocateSelf = locateSelf as ReturnType<typeof vi.fn>;
const mockAskNpmRoot = askNpmRoot as ReturnType<typeof vi.fn>;
const mockInspectGlobalRoot = inspectGlobalRoot as ReturnType<typeof vi.fn>;

beforeEach(() => {
	vi.clearAllMocks();
});

describe("resolveGlobalInstall", () => {
	it("is installed with the running entry and never asks npm when the server is the global install", async () => {
		mockLocateSelf.mockResolvedValue("C:/global/aidemd-mcp/dist/index.js");

		await expect(resolveGlobalInstall()).resolves.toEqual({ state: "installed", entry: "C:/global/aidemd-mcp/dist/index.js" });
		expect(mockAskNpmRoot).not.toHaveBeenCalled();
		expect(mockInspectGlobalRoot).not.toHaveBeenCalled();
	});

	it("is unchecked with npm's message when npm cannot answer", async () => {
		mockLocateSelf.mockResolvedValue(null);
		mockAskNpmRoot.mockResolvedValue({ error: { code: "timed-out", message: "npm root -g did not answer within 10 seconds" } });

		await expect(resolveGlobalInstall()).resolves.toEqual({ state: "unchecked", reason: "npm root -g did not answer within 10 seconds" });
		expect(mockInspectGlobalRoot).not.toHaveBeenCalled();
	});

	it("returns inspectGlobalRoot's answer unchanged, asking npm once", async () => {
		const answer = { state: "missing", root: "/g", installCommand: "npm i -g x" };
		mockLocateSelf.mockResolvedValue(null);
		mockAskNpmRoot.mockResolvedValue({ data: "/g" });
		mockInspectGlobalRoot.mockResolvedValue(answer);

		await expect(resolveGlobalInstall()).resolves.toBe(answer);
		expect(mockAskNpmRoot).toHaveBeenCalledTimes(1);
		expect(mockInspectGlobalRoot).toHaveBeenCalledWith({ root: "/g" });
	});
});
