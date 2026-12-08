import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/util/readInstalledVersion/index.js", () => ({ default: vi.fn() }));

import readInstalledVersion from "@/util/readInstalledVersion/index.js";
import resolveOnDisk from "./index.js";

const mockInstalled = readInstalledVersion as ReturnType<typeof vi.fn>;

beforeEach(() => {
	vi.resetAllMocks();
});

describe("resolveOnDisk", () => {
	it("reports a newer version on disk", () => {
		mockInstalled.mockReturnValue("1.3.0");
		expect(resolveOnDisk({ running: "1.2.3" })).toEqual({ version: "1.3.0", newer: true });
	});

	it("reports an equal version as not newer", () => {
		mockInstalled.mockReturnValue("1.2.3");
		expect(resolveOnDisk({ running: "1.2.3" })).toEqual({ version: "1.2.3", newer: false });
	});

	it("reports an older version on disk as not newer", () => {
		mockInstalled.mockReturnValue("1.1.0");
		expect(resolveOnDisk({ running: "1.2.3" })).toEqual({ version: "1.1.0", newer: false });
	});

	it("reports not newer when the running version is unknown", () => {
		mockInstalled.mockReturnValue("1.3.0");
		expect(resolveOnDisk({ running: "unknown" })).toEqual({ version: "1.3.0", newer: false });
	});

	it("returns null when the version on disk cannot be read", () => {
		mockInstalled.mockReturnValue(null);
		expect(resolveOnDisk({ running: "1.2.3" })).toBeNull();
	});
});
