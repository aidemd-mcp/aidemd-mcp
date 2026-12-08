import { describe, it, expect } from "vitest";
import isLatestOnDisk from "./index.js";

describe("isLatestOnDisk", () => {
	it("is true when the version on disk equals latest", () => {
		expect(isLatestOnDisk({ onDiskVersion: "1.3.0", latest: "1.3.0" })).toBe(true);
	});

	it("is true when the version on disk is newer than latest", () => {
		expect(isLatestOnDisk({ onDiskVersion: "1.4.0", latest: "1.3.0" })).toBe(true);
	});

	it("is false when the version on disk is older than latest", () => {
		expect(isLatestOnDisk({ onDiskVersion: "1.2.0", latest: "1.3.0" })).toBe(false);
	});

	it("is false when the version on disk could not be read", () => {
		expect(isLatestOnDisk({ onDiskVersion: null, latest: "1.3.0" })).toBe(false);
	});

	it("is false when the version on disk is unparseable", () => {
		expect(isLatestOnDisk({ onDiskVersion: "garbage", latest: "1.3.0" })).toBe(false);
	});
});
