import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/service/telemetry/consent/turnOn/index.js", () => ({ default: vi.fn() }));

import consentTurnOn from "@/service/telemetry/consent/turnOn/index.js";
import noticeText from "@/service/telemetry/consent/noticeText/index.js";
import turnOn from "./index.js";

const mockConsentTurnOn = consentTurnOn as ReturnType<typeof vi.fn>;

beforeEach(() => {
	vi.clearAllMocks();
});

describe("turnOn", () => {
	it.each([
		["turned-on", { outcome: "turned-on", noticeRecorded: false }],
		["already-on", { outcome: "already-on" }],
	])("writes one confirmation line and returns 0 on %s when the notice was already seen", async (_name, outcome) => {
		mockConsentTurnOn.mockResolvedValue(outcome);
		const lines: string[] = [];

		const code = await turnOn({ interactive: true, write: (line) => lines.push(line) });

		expect(code).toBe(0);
		expect(lines).toEqual(["Telemetry is on."]);
		expect(mockConsentTurnOn).toHaveBeenCalledWith({ interactive: true });
	});

	it("prints the notice text once, then the confirmation, when this on recorded the notice", async () => {
		mockConsentTurnOn.mockResolvedValue({ outcome: "turned-on", noticeRecorded: true });
		const lines: string[] = [];

		const code = await turnOn({ interactive: true, write: (line) => lines.push(line) });

		expect(code).toBe(0);
		expect(lines).toEqual([noticeText, "Telemetry is on."]);
	});

	it.each([
		["do-not-track", "DO_NOT_TRACK is set"],
		["aidemd-disabled", "AIDEMD_TELEMETRY_DISABLED is set"],
		["ci", "CI detected"],
		["non-interactive", "not an interactive terminal"],
	])("a refusal under %s names the switch and returns 1", async (decidedBy, label) => {
		mockConsentTurnOn.mockResolvedValue({ outcome: "refused", decidedBy });
		const lines: string[] = [];

		const code = await turnOn({ interactive: false, write: (line) => lines.push(line) });

		expect(code).toBe(1);
		expect(lines).toEqual([`Telemetry stays off: ${label}.`]);
		expect(lines).not.toContain(noticeText);
	});
});
