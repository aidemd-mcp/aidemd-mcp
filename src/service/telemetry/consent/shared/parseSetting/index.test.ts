import { describe, it, expect } from "vitest";
import parseSetting from "./index.js";

const defaults = {
	version: 1,
	noticeShownAt: null,
	enabled: false,
	enabledSince: null,
	disabledBy: null,
	installId: null,
	lastHandledDay: null,
};

const unreadable = { ...defaults, disabledBy: "unreadable" };

const full = {
	version: 1,
	noticeShownAt: "2026-12-01T10:02:11.000Z",
	enabled: true,
	enabledSince: "2026-12-01",
	disabledBy: null,
	installId: "8b0c5f0e-3c1e-4a57-9b1d-2f1f6e0a4c3d",
	lastHandledDay: "2026-12-02",
};

describe("parseSetting", () => {
	it("reads null (missing file) as the defaults", () => {
		expect(parseSetting(null)).toEqual(defaults);
	});

	it.each([
		["garbage", "not json at all"],
		["empty text", ""],
		["an empty object", "{}"],
		["an array", "[]"],
		["JSON null", "null"],
		["version 2", JSON.stringify({ ...full, version: 2 })],
		["a numeric installId", JSON.stringify({ ...full, installId: 7 })],
		["an impossible date", JSON.stringify({ ...full, enabledSince: "2026-02-30" })],
		["an impossible lastHandledDay", JSON.stringify({ ...full, lastHandledDay: "2026-13-01" })],
		["a non-ISO noticeShownAt", JSON.stringify({ ...full, noticeShownAt: "yesterday" })],
		["an unknown disabledBy", JSON.stringify({ ...full, disabledBy: "someone" })],
		["a non-boolean enabled", JSON.stringify({ ...full, enabled: "yes" })],
		["a missing field", JSON.stringify({ ...full, installId: undefined })],
	])("reads %s as the unreadable setting", (_name, text) => {
		expect(parseSetting(text)).toEqual(unreadable);
	});

	it("round-trips a valid file persisted with disabledBy unreadable", () => {
		const setting = { ...full, enabled: false, disabledBy: "unreadable" };

		expect(parseSetting(JSON.stringify(setting))).toEqual(setting);
	});

	it.each([
		["a version-7 id", "018f3f2a-7b6c-7d4e-8f00-1a2b3c4d5e6f"],
		["a version-1 id", "6ba7b810-9dad-11d1-80b4-00c04fd430c8"],
		["text that is not a UUID", "not-a-uuid"],
	])("an id that is not version 4, %s, reads as no id and no notice with every other field kept", (_name, installId) => {
		const setting = {
			...full,
			enabled: false,
			disabledBy: "user",
			lastHandledDay: "2026-12-03",
			installId,
		};

		expect(parseSetting(JSON.stringify(setting))).toEqual({
			...setting,
			installId: null,
			noticeShownAt: null,
		});
	});

	it("round-trips a full valid file unchanged", () => {
		expect(parseSetting(JSON.stringify(full))).toEqual(full);
	});

	it("round-trips a noticeShownAt without seconds, as zod 3 read it", () => {
		const setting = { ...full, noticeShownAt: "2026-12-01T10:02Z" };

		expect(parseSetting(JSON.stringify(setting))).toEqual(setting);
	});

	it.each(["user", "do-not-track", "aidemd-disabled"] as const)("accepts disabledBy %s", (disabledBy) => {
		const setting = { ...full, enabled: false, disabledBy };

		expect(parseSetting(JSON.stringify(setting))).toEqual(setting);
	});

	it("accepts a file that was never enabled", () => {
		const setting = { ...defaults, noticeShownAt: "2026-12-01T10:02:11.000Z" };

		expect(parseSetting(JSON.stringify(setting))).toEqual(setting);
	});

	it("returns a fresh object each call so a caller's change never leaks into the defaults", () => {
		const first = parseSetting(null);
		first.enabled = true;

		expect(parseSetting(null)).toEqual(defaults);
	});
});
