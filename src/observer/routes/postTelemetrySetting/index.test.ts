import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ObserverContext, TelemetryView } from "../../types/index.js";

vi.mock("@/service/telemetry/consent/recordNoticeShown/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/readSetting/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/shared/findBlockingSwitch/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/turnOn/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/turnOff/index.js", () => ({ default: vi.fn() }));
vi.mock("../../shared/buildTelemetryView/index.js", () => ({ default: vi.fn() }));

import readSetting from "@/service/telemetry/consent/readSetting/index.js";
import findBlockingSwitch from "@/service/telemetry/consent/shared/findBlockingSwitch/index.js";
import recordNoticeShown from "@/service/telemetry/consent/recordNoticeShown/index.js";
import turnOff from "@/service/telemetry/consent/turnOff/index.js";
import turnOn from "@/service/telemetry/consent/turnOn/index.js";
import buildTelemetryView from "../../shared/buildTelemetryView/index.js";
import postTelemetrySetting from "./index.js";

const mockReadSetting = readSetting as ReturnType<typeof vi.fn>;
const mockFindBlockingSwitch = findBlockingSwitch as ReturnType<typeof vi.fn>;
const SHOWN = { version: 1, noticeShownAt: "2026-12-01T10:02:11.000Z", enabled: false, enabledSince: null, disabledBy: null, installId: null, lastHandledDay: null };
const mockTurnOn = turnOn as ReturnType<typeof vi.fn>;
const mockTurnOff = turnOff as ReturnType<typeof vi.fn>;
const VIEW: TelemetryView = { allowed: true, decidedBy: "setting-on", enabled: true, disabledBy: null, noticeShown: true, noticeText: "text" };

async function call(value: string): Promise<{ status: number; body: Record<string, unknown> }> {
	const sent = { status: 0, body: "" };
	const res = {
		writeHead: (status: number) => {
			sent.status = status;
		},
		end: (text: string) => {
			sent.body = text;
		},
	} as unknown as ServerResponse;
	await postTelemetrySetting({ req: {} as IncomingMessage, res, url: new URL(`http://127.0.0.1/api/telemetry/setting/${value}`), params: { value }, ctx: {} as ObserverContext });
	return { status: sent.status, body: JSON.parse(sent.body) };
}

beforeEach(() => {
	vi.clearAllMocks();
	(buildTelemetryView as ReturnType<typeof vi.fn>).mockResolvedValue(VIEW);
	mockReadSetting.mockResolvedValue(SHOWN);
	mockFindBlockingSwitch.mockReturnValue(null);
});

describe("postTelemetrySetting route", () => {
	it.each([["turned-on"], ["already-on"]])("turns on as an interactive caller and answers 200 with the view when %s", async (outcome) => {
		mockTurnOn.mockResolvedValue({ outcome });

		expect(await call("on")).toEqual({ status: 200, body: { data: VIEW } });
		expect(mockTurnOn).toHaveBeenCalledWith({ interactive: true });
		expect(mockTurnOff).not.toHaveBeenCalled();
	});

	it("answers 409 Read the notice first when the notice is unrecorded, calling no consent write", async () => {
		mockReadSetting.mockResolvedValue({ ...SHOWN, noticeShownAt: null });

		expect(await call("on")).toEqual({ status: 409, body: { error: { message: "Read the notice first.", details: "notice-not-shown" } } });
		expect(mockTurnOn).not.toHaveBeenCalled();
		expect(mockTurnOff).not.toHaveBeenCalled();
		expect(recordNoticeShown).not.toHaveBeenCalled();
		expect(buildTelemetryView).not.toHaveBeenCalled();
	});

	it("names the switch, not the notice, when a switch is set and the notice is unrecorded", async () => {
		mockReadSetting.mockResolvedValue({ ...SHOWN, noticeShownAt: null });
		mockFindBlockingSwitch.mockReturnValue("ci");
		mockTurnOn.mockResolvedValue({ outcome: "refused", decidedBy: "ci" });

		expect(await call("on")).toEqual({
			status: 409,
			body: { error: { message: "Telemetry stays off: CI is set for the observer.", details: "ci" } },
		});
	});

	it("still turns off with the notice unrecorded", async () => {
		mockReadSetting.mockResolvedValue({ ...SHOWN, noticeShownAt: null });

		expect(await call("off")).toEqual({ status: 200, body: { data: VIEW } });
		expect(mockTurnOff).toHaveBeenCalledOnce();
		expect(mockReadSetting).not.toHaveBeenCalled();
		expect(recordNoticeShown).not.toHaveBeenCalled();
	});

	it("turns off and answers 200 with the view", async () => {
		expect(await call("off")).toEqual({ status: 200, body: { data: VIEW } });
		expect(mockTurnOff).toHaveBeenCalledOnce();
		expect(mockTurnOn).not.toHaveBeenCalled();
	});

	it("answers 409 naming the switch when an on is refused, and writes nothing else", async () => {
		mockTurnOn.mockResolvedValue({ outcome: "refused", decidedBy: "ci" });

		expect(await call("on")).toEqual({
			status: 409,
			body: { error: { message: "Telemetry stays off: CI is set for the observer.", details: "ci" } },
		});
		expect(mockTurnOff).not.toHaveBeenCalled();
		expect(recordNoticeShown).not.toHaveBeenCalled();
		expect(buildTelemetryView).not.toHaveBeenCalled();
	});

	it("answers 404 for any other value and calls no consent write", async () => {
		expect(await call("maybe")).toEqual({ status: 404, body: { error: { message: "No such telemetry setting." } } });
		expect(mockTurnOn).not.toHaveBeenCalled();
		expect(mockTurnOff).not.toHaveBeenCalled();
		expect(recordNoticeShown).not.toHaveBeenCalled();
	});
});
