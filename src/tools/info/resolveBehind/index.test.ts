import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("./readAideLaunchMode/index.js", () => ({ default: vi.fn() }));
vi.mock("./fetchPublishedVersions/index.js", () => ({ default: vi.fn() }));
vi.mock("@/util/isVersionBehind/index.js", () => ({ default: vi.fn() }));
vi.mock("./listSkippedVersions/index.js", () => ({ default: vi.fn() }));
vi.mock("./resolveHighlights/index.js", () => ({ default: vi.fn() }));
vi.mock("./isLatestOnDisk/index.js", () => ({ default: vi.fn() }));

import readAideLaunchMode from "./readAideLaunchMode/index.js";
import fetchPublishedVersions from "./fetchPublishedVersions/index.js";
import isVersionBehind from "@/util/isVersionBehind/index.js";
import listSkippedVersions from "./listSkippedVersions/index.js";
import resolveHighlights from "./resolveHighlights/index.js";
import isLatestOnDisk from "./isLatestOnDisk/index.js";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import resolveBehind from "./index.js";

const mockLaunch = readAideLaunchMode as ReturnType<typeof vi.fn>;
const mockPublished = fetchPublishedVersions as ReturnType<typeof vi.fn>;
const mockBehind = isVersionBehind as ReturnType<typeof vi.fn>;
const mockSkipped = listSkippedVersions as ReturnType<typeof vi.fn>;
const mockHighlights = resolveHighlights as ReturnType<typeof vi.fn>;
const mockLatestOnDisk = isLatestOnDisk as ReturnType<typeof vi.fn>;

const VERSIONS = ["0.12.0", "0.13.0", "0.13.1"];
const HIGHLIGHTS = ["a new board review", "a fixed brain-config skip"];

beforeEach(() => {
	vi.resetAllMocks();
	mockLaunch.mockResolvedValue("global");
	mockPublished.mockResolvedValue({ latest: "0.13.1", versions: VERSIONS });
	mockBehind.mockReturnValue(true);
	mockSkipped.mockReturnValue(["0.13.1", "0.13.0"]);
	mockHighlights.mockResolvedValue(HIGHLIGHTS);
	mockLatestOnDisk.mockReturnValue(false);
});

describe("resolveBehind", () => {
	it("returns the full notice for a global launch that is behind", async () => {
		expect(await resolveBehind("/root", "0.12.0", null)).toEqual({
			installed: "0.12.0",
			latest: "0.13.1",
			launch: "global",
			versionsBehind: 2,
			highlights: HIGHLIGHTS,
			latestOnDisk: false,
		});
		expect(mockPublished).toHaveBeenCalledWith(aidePackage.name);
		expect(mockBehind).toHaveBeenCalledWith("0.12.0", "0.13.1");
		expect(mockSkipped).toHaveBeenCalledWith("0.12.0", "0.13.1", VERSIONS);
		expect(mockHighlights).toHaveBeenCalledWith(aidePackage.name, "0.13.1", [
			"0.13.1",
			"0.13.0",
		]);
		for (const formerName of aidePackage.formerNames) {
			expect(mockPublished).not.toHaveBeenCalledWith(formerName);
			expect(mockHighlights).not.toHaveBeenCalledWith(formerName, expect.anything(), expect.anything());
		}
	});

	it("judges a local (npx) launch on the running version", async () => {
		mockLaunch.mockResolvedValue("local");
		expect(await resolveBehind("/root", "0.12.0", null)).toEqual({
			installed: "0.12.0",
			latest: "0.13.1",
			launch: "local",
			versionsBehind: 2,
			highlights: HIGHLIGHTS,
			latestOnDisk: false,
		});
	});

	it("still returns the notice when highlights are unavailable", async () => {
		mockHighlights.mockResolvedValue([]);
		expect(await resolveBehind("/root", "0.12.0", null)).toEqual({
			installed: "0.12.0",
			latest: "0.13.1",
			launch: "global",
			versionsBehind: 2,
			highlights: [],
			latestOnDisk: false,
		});
	});

	it("returns null when no aide entry is found, without hitting the network", async () => {
		mockLaunch.mockResolvedValue(null);
		expect(await resolveBehind("/root", "0.12.0", null)).toBeNull();
		expect(mockPublished).not.toHaveBeenCalled();
	});

	it.each(["global", "local"])(
		"returns null for an unknown server version on a %s launch without hitting the network",
		async (launch) => {
			mockLaunch.mockResolvedValue(launch);
			expect(await resolveBehind("/root", "unknown", null)).toBeNull();
			expect(mockPublished).not.toHaveBeenCalled();
		},
	);

	it("returns null when the published versions cannot be fetched", async () => {
		mockPublished.mockResolvedValue(null);
		expect(await resolveBehind("/root", "0.12.0", null)).toBeNull();
		expect(mockHighlights).not.toHaveBeenCalled();
	});

	it("returns null when up to date, without listing or fetching highlights", async () => {
		mockBehind.mockReturnValue(false);
		expect(await resolveBehind("/root", "0.13.1", null)).toBeNull();
		expect(mockSkipped).not.toHaveBeenCalled();
		expect(mockHighlights).not.toHaveBeenCalled();
	});

	it("forwards the version on disk with latest to isLatestOnDisk and reports a true answer", async () => {
		mockLatestOnDisk.mockReturnValue(true);
		const notice = await resolveBehind("/root", "0.12.0", "0.13.1");
		expect(mockLatestOnDisk).toHaveBeenCalledWith({ onDiskVersion: "0.13.1", latest: "0.13.1" });
		expect(notice?.latestOnDisk).toBe(true);
	});

	it("reports latestOnDisk false when isLatestOnDisk answers false", async () => {
		mockLatestOnDisk.mockReturnValue(false);
		const notice = await resolveBehind("/root", "0.12.0", "0.12.5");
		expect(mockLatestOnDisk).toHaveBeenCalledWith({ onDiskVersion: "0.12.5", latest: "0.13.1" });
		expect(notice?.latestOnDisk).toBe(false);
	});

	it("returns null whatever is on disk when the running version is not behind", async () => {
		mockBehind.mockReturnValue(false);
		mockLatestOnDisk.mockReturnValue(true);
		expect(await resolveBehind("/root", "0.13.1", "0.13.1")).toBeNull();
		expect(mockLatestOnDisk).not.toHaveBeenCalled();
	});
});
