import { describe, it, expect } from "vitest";
import unreadableSetting from "@/service/telemetry/consent/shared/unreadableSetting/index.js";

describe("unreadableSetting", () => {
	it("is off, decided by the unreadable setting, with nothing trusted", () => {
		expect(unreadableSetting()).toEqual({
			version: 1,
			noticeShownAt: null,
			enabled: false,
			enabledSince: null,
			disabledBy: "unreadable",
			installId: null,
			lastHandledDay: null,
		});
	});

	it("returns a fresh object each call", () => {
		const first = unreadableSetting();
		first.enabled = true;
		expect(unreadableSetting()).not.toBe(first);
		expect(unreadableSetting().enabled).toBe(false);
	});
});
