import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/service/telemetry/consent/decide/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/readSetting/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/recordNoticeShown/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/turnOn/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/turnOff/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/resetId/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/consent/claimDay/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/telemetry/recordToolCall/prune/index.js", () => ({ default: vi.fn() }));
vi.mock("./findNextPayload/index.js", () => ({ default: vi.fn() }));

import decide from "@/service/telemetry/consent/decide/index.js";
import readSetting from "@/service/telemetry/consent/readSetting/index.js";
import recordNoticeShown from "@/service/telemetry/consent/recordNoticeShown/index.js";
import turnOn from "@/service/telemetry/consent/turnOn/index.js";
import turnOff from "@/service/telemetry/consent/turnOff/index.js";
import resetId from "@/service/telemetry/consent/resetId/index.js";
import claimDay from "@/service/telemetry/consent/claimDay/index.js";
import prune from "@/service/telemetry/recordToolCall/prune/index.js";
import noticeText from "@/service/telemetry/consent/noticeText/index.js";
import findNextPayload from "./findNextPayload/index.js";
import showStatus from "./index.js";
import type { TelemetrySetting } from "@/service/telemetry/types/index.js";

const mockDecide = decide as ReturnType<typeof vi.fn>;
const mockReadSetting = readSetting as ReturnType<typeof vi.fn>;
const mockFindNextPayload = findNextPayload as ReturnType<typeof vi.fn>;

const NOW = new Date("2026-12-04T10:00:00.000Z");

function makeSetting(overrides: Partial<TelemetrySetting> = {}): TelemetrySetting {
	return {
		version: 1,
		noticeShownAt: "2026-12-01T10:00:00.000Z",
		enabled: true,
		enabledSince: "2026-12-01",
		disabledBy: null,
		installId: "id-1",
		lastHandledDay: null,
		...overrides,
	};
}

async function run(): Promise<{ code: number; lines: string[] }> {
	const lines: string[] = [];
	const code = await showStatus({ interactive: true, write: (line) => lines.push(line), now: NOW });
	return { code, lines };
}

beforeEach(() => {
	vi.clearAllMocks();
	mockDecide.mockResolvedValue({ allowed: true, decidedBy: "setting-on" });
	mockReadSetting.mockResolvedValue(makeSetting());
	mockFindNextPayload.mockResolvedValue(null);
});

describe("showStatus", () => {
	it("calls no consent write and no prune", async () => {
		mockFindNextPayload.mockResolvedValue({ day: "2026-12-03", payload: { installId: "id-1" } });

		await run();

		for (const write of [recordNoticeShown, turnOn, turnOff, resetId, claimDay, prune]) {
			expect(write).not.toHaveBeenCalled();
		}
	});

	it("prints the notice, a blank line, then the decision", async () => {
		const { code, lines } = await run();

		expect(code).toBe(0);
		expect(lines.slice(0, 3)).toEqual([noticeText, "", "Would send: yes (per-user setting: on)"]);
	});

	it("under DO_NOT_TRACK says no with the switch and still prints the payload", async () => {
		const payload = { schema: 2, installId: "id-1", day: "2026-12-03", sessions: 2 };
		mockDecide.mockResolvedValue({ allowed: false, decidedBy: "do-not-track" });
		mockReadSetting.mockResolvedValue(makeSetting({ enabled: false, disabledBy: "do-not-track" }));
		mockFindNextPayload.mockResolvedValue({ day: "2026-12-03", payload });

		const { lines } = await run();

		expect(lines).toContain("Would send: no (DO_NOT_TRACK is set)");
		expect(lines).toContain("Turned off by: DO_NOT_TRACK");
		expect(lines).toContain("Next ping, for 2026-12-03:");
		expect(lines).toContain(JSON.stringify(payload, null, 2));
	});

	it.each([
		["setting-unreadable", { allowed: false, decidedBy: "setting-unreadable" }],
		["non-interactive", { allowed: false, decidedBy: "non-interactive" }],
	] as const)("explains an unreadable setting file and the way back when decided by %s", async (_name, decision) => {
		mockDecide.mockResolvedValue(decision);
		mockReadSetting.mockResolvedValue(
			makeSetting({ enabled: false, disabledBy: "unreadable", noticeShownAt: null, installId: null, enabledSince: null }),
		);

		const { lines } = await run();

		if (decision.decidedBy === "setting-unreadable") {
			expect(lines).toContain("Would send: no (per-user setting could not be read: off)");
		}
		expect(lines).toContain("Turned off by: a setting file that could not be read");
		expect(lines).toContain(
			"The telemetry setting file could not be read, so telemetry stays off until you turn it back on: run `aidemd-mcp telemetry on` in a terminal, or use the switch on the observer page.",
		);
	});

	it.each([
		["user", "you"],
		["do-not-track", "DO_NOT_TRACK"],
		["aidemd-disabled", "AIDEMD_TELEMETRY_DISABLED"],
	] as const)("names %s as %s when off", async (disabledBy, label) => {
		mockReadSetting.mockResolvedValue(makeSetting({ enabled: false, disabledBy }));

		const { lines } = await run();

		expect(lines).toContain(`Turned off by: ${label}`);
	});

	describe("an unreadable setting file", () => {
		const TURN_BACK_ON =
			"The telemetry setting file could not be read, so telemetry stays off until you turn it back on: run `aidemd-mcp telemetry on` in a terminal, or use the switch on the observer page.";
		const unreadable = () =>
			makeSetting({ enabled: false, disabledBy: "unreadable", noticeShownAt: null, installId: null, enabledSince: null });

		it("names the unreadable setting as the deciding row, says why it is off and how to turn it back on", async () => {
			mockDecide.mockResolvedValue({ allowed: false, decidedBy: "setting-unreadable" });
			mockReadSetting.mockResolvedValue(unreadable());

			const { lines } = await run();

			expect(lines).toContain("Would send: no (per-user setting could not be read: off)");
			expect(lines).toContain("Turned off by: a setting file that could not be read");
			expect(lines).toContain(TURN_BACK_ON);
		});

		it("still explains the file when a piped status is decided by non-interactive", async () => {
			mockDecide.mockResolvedValue({ allowed: false, decidedBy: "non-interactive" });
			mockReadSetting.mockResolvedValue(unreadable());

			const { lines } = await run();

			expect(lines).toContain("Turned off by: a setting file that could not be read");
			expect(lines).toContain(TURN_BACK_ON);
		});

		it("prints the turn-back-on line only for an unreadable setting", async () => {
			mockReadSetting.mockResolvedValue(makeSetting({ enabled: false, disabledBy: "user" }));

			const { lines } = await run();

			expect(lines).not.toContain(TURN_BACK_ON);
		});
	});

	it("prints no Turned off by line while on", async () => {
		const { lines } = await run();

		expect(lines.some((line) => line.startsWith("Turned off by:"))).toBe(false);
	});

	it("with no id prints none yet and the payload carries a null installId", async () => {
		const payload = { installId: null, day: "2026-12-03" };
		mockReadSetting.mockResolvedValue(makeSetting({ installId: null }));
		mockFindNextPayload.mockResolvedValue({ day: "2026-12-03", payload });

		const { lines } = await run();

		expect(lines).toContain("Install id: none yet");
		expect(lines.join("\n")).toContain('"installId": null');
	});

	it("prints the install id when one exists", async () => {
		const { lines } = await run();

		expect(lines).toContain("Install id: id-1");
	});

	it("prints the no-day line naming today when nothing is waiting", async () => {
		const { lines } = await run();

		expect(lines.at(-1)).toBe("No finished day is waiting; the next is today (2026-12-04, UTC) once it ends.");
	});

	it("hands findNextPayload today and the setting it read", async () => {
		const setting = makeSetting({ lastHandledDay: "2026-12-02" });
		mockReadSetting.mockResolvedValue(setting);

		await run();

		expect(mockFindNextPayload).toHaveBeenCalledWith({ today: "2026-12-04", setting });
	});

	it("prints JSON that parses back to the composed payload", async () => {
		const payload = { schema: 2, installId: "id-1", day: "2026-12-03", sessions: 2, qa: { passed: 1, issues: 0 } };
		mockFindNextPayload.mockResolvedValue({ day: "2026-12-03", payload });

		const { lines } = await run();

		expect(JSON.parse(lines.at(-1)!)).toEqual(payload);
	});
});
