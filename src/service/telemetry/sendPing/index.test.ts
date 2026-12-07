import { describe, it, expect, vi, beforeEach } from "vitest";
import { examplePing } from "@aidemd-mcp/telemetry-contract";
import type { DecidedBy, TelemetrySetting, UsagePayload } from "@/service/telemetry/types/index.js";

const state = vi.hoisted(() => ({
	setting: {} as TelemetrySetting,
	decideWith: (() => ({ allowed: true, decidedBy: "setting-on" })) as (call: number) => { allowed: boolean; decidedBy: DecidedBy },
	decideCalls: 0,
	order: [] as string[],
	claimError: null as Error | null,
	alreadyClaimed: [] as string[],
	onDecide: null as null | (() => void),
}));

vi.mock("@/service/telemetry/consent/readSetting/index.js", () => ({
	default: async () => ({ ...state.setting }),
}));
vi.mock("@/service/telemetry/consent/decide/index.js", () => ({
	default: async () => {
		state.decideCalls += 1;
		state.onDecide?.();
		return state.decideWith(state.decideCalls);
	},
}));
vi.mock("@/service/telemetry/consent/claimDay/index.js", () => ({
	default: async ({ day }: { day: string }) => {
		if (state.claimError !== null) throw state.claimError;
		state.order.push(`claim:${day}`);
		if (state.alreadyClaimed.includes(day)) return { claimed: false };
		const last = state.setting.lastHandledDay;
		if (last === null || day > last) state.setting.lastHandledDay = day;
		return { claimed: true };
	},
}));

import sendPing from "./index.js";

const TODAY = "2026-12-10";
const INSTALL_ID = "8b0c5f0e-3c1e-4a57-9b1d-2f1f6e0a4c3d";
const VERSION = "0.26.0";
const ok = { allowed: true, decidedBy: "setting-on" } as const;

const setting = (over: Partial<TelemetrySetting> = {}): TelemetrySetting => ({
	version: 1,
	noticeShownAt: "2026-11-01T00:00:00.000Z",
	enabled: true,
	enabledSince: "2026-11-01",
	disabledBy: null,
	installId: INSTALL_ID,
	lastHandledDay: "2026-12-05",
	...over,
});

/** A ping built from the contract's example; an empty day has no sessions and no tool calls. */
const payloadFor = (day: string, empty = false): UsagePayload => {
	const toolCalls = empty
		? (Object.fromEntries(Object.keys(examplePing.toolCalls).map((name) => [name, 0])) as UsagePayload["toolCalls"])
		: { ...examplePing.toolCalls, aide_read: 3 };
	return { ...examplePing, installId: INSTALL_ID, day, sessions: empty ? 0 : 2, toolCalls };
};

const composer = (emptyDays: string[] = []) =>
	vi.fn(async ({ day }: { day: string }) => {
		state.order.push(`compose:${day}`);
		return payloadFor(day, emptyDays.includes(day));
	});

const poster = (failDays: string[] = []) =>
	vi.fn(async ({ payload }: { payload: UsagePayload }) => {
		state.order.push(`post:${payload.day}`);
		return failDays.includes(payload.day)
			? { error: { code: "TIMEOUT" as const, message: "slow" } }
			: { data: { status: 200 } };
	});

let log: ReturnType<typeof vi.fn<(line: string) => void>>;

const run = (compose: ReturnType<typeof composer>, post: unknown, version: string = VERSION) =>
	sendPing({
		today: TODAY,
		interactive: true,
		compose: compose as never,
		post: post as never,
		log,
		version,
	});

beforeEach(() => {
	state.setting = setting();
	state.decideWith = () => ok;
	state.decideCalls = 0;
	state.order = [];
	state.claimError = null;
	state.alreadyClaimed = [];
	state.onDecide = null;
	log = vi.fn<(line: string) => void>();
});

describe("sendPing", () => {
	it("records the claim before the post for every sent day, oldest first", async () => {
		const report = await run(composer(), poster());

		expect(report.stoppedBy).toBeNull();
		expect(report.days).toEqual([
			{ day: "2026-12-06", outcome: "sent" },
			{ day: "2026-12-07", outcome: "sent" },
			{ day: "2026-12-08", outcome: "sent" },
			{ day: "2026-12-09", outcome: "sent" },
		]);
		for (const day of ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"]) {
			expect(state.order.indexOf(`claim:${day}`)).toBeLessThan(state.order.indexOf(`post:${day}`));
		}
	});

	it("asks consent before every day, catch-up days included", async () => {
		await run(composer(), poster());

		expect(state.decideCalls).toBe(4);
	});

	it("claims the remaining days unsent, composing nothing, once the setting turns off", async () => {
		state.setting = setting({ lastHandledDay: "2026-12-02" }); // seven days due
		state.decideWith = (call) => (call <= 2 ? ok : { allowed: false, decidedBy: "setting-off" });
		const compose = composer();
		const post = poster();

		const report = await run(compose, post);

		expect(report.days.map((entry) => entry.outcome)).toEqual(["sent", "sent", "switched-off", "switched-off", "switched-off", "switched-off", "switched-off"]);
		expect(compose).toHaveBeenCalledTimes(2);
		expect(post).toHaveBeenCalledTimes(2);
		expect(state.setting.lastHandledDay).toBe("2026-12-09");
	});

	it.each(["do-not-track", "aidemd-disabled", "ci"] as const)("claims the day unsent when consent says %s", async (decidedBy) => {
		state.decideWith = () => ({ allowed: false, decidedBy });
		const post = poster();

		const report = await run(composer(), post);

		expect(report.days.every((entry) => entry.outcome === "switched-off")).toBe(true);
		expect(post).not.toHaveBeenCalled();
	});

	it.each(["notice-this-run", "notice-not-shown", "non-interactive"] as const)(
		"stops without claiming or composing when consent says %s",
		async (decidedBy) => {
			state.decideWith = () => ({ allowed: false, decidedBy });
			const compose = composer();
			const post = poster();

			const report = await run(compose, post);

			expect(report).toEqual({ days: [], stoppedBy: decidedBy });
			expect(state.setting.lastHandledDay).toBe("2026-12-05");
			expect(compose).not.toHaveBeenCalled();
			expect(post).not.toHaveBeenCalled();
		},
	);

	it("claims an empty day and does not post it", async () => {
		const post = poster();

		const report = await run(composer(["2026-12-07"]), post);

		expect(report.days[1]).toEqual({ day: "2026-12-07", outcome: "empty" });
		expect(post).toHaveBeenCalledTimes(3);
		expect(state.order).toContain("claim:2026-12-07");
		expect(state.order).not.toContain("post:2026-12-07");
	});

	it("leaves a failed day claimed and still sends the next day", async () => {
		const report = await run(composer(), poster(["2026-12-07"]));

		expect(report.days.map((entry) => entry.outcome)).toEqual(["sent", "failed", "sent", "sent"]);
		expect(state.order).toContain("claim:2026-12-07");
		expect(state.order.filter((step) => step === "post:2026-12-07")).toHaveLength(1);
	});

	it("skips a day another process already claimed: no post, not counted", async () => {
		state.alreadyClaimed = ["2026-12-07"];
		const post = poster();

		const report = await run(composer(), post);

		expect(report.stoppedBy).toBeNull();
		expect(report.days.map((entry) => entry.day)).toEqual(["2026-12-06", "2026-12-08", "2026-12-09"]);
		expect(post).toHaveBeenCalledTimes(3);
		expect(state.order).toContain("claim:2026-12-07");
		expect(state.order).not.toContain("post:2026-12-07");
	});

	it("stops with claim-failed and posts nothing when the claim rejects", async () => {
		state.claimError = new Error("disk full");
		const post = poster();

		const report = await run(composer(), post);

		expect(report).toEqual({ days: [], stoppedBy: "claim-failed" });
		expect(post).not.toHaveBeenCalled();
	});

	it("stops with compose-failed and claims nothing when compose rejects", async () => {
		const compose = vi.fn(async () => {
			throw new Error("unreadable");
		});
		const post = poster();

		const report = await sendPing({ today: TODAY, interactive: true, compose: compose as never, post: post as never, log, version: VERSION });

		expect(report).toEqual({ days: [], stoppedBy: "compose-failed" });
		expect(state.setting.lastHandledDay).toBe("2026-12-05");
		expect(post).not.toHaveBeenCalled();
	});

	it("stops as notice-not-shown when there is no install id", async () => {
		state.setting = setting({ installId: null });
		const compose = composer();

		const report = await run(compose, poster());

		expect(report).toEqual({ days: [], stoppedBy: "notice-not-shown" });
		expect(compose).not.toHaveBeenCalled();
	});

	it("never overlaps posts: the next post starts only after the previous resolves", async () => {
		const events: string[] = [];
		const post = vi.fn(async ({ payload }: { payload: UsagePayload }) => {
			events.push(`start:${payload.day}`);
			await new Promise((resolve) => setTimeout(resolve, 5));
			events.push(`end:${payload.day}`);
			return { data: { status: 200 } };
		});

		await run(composer(), post as never);

		expect(events).toEqual([
			"start:2026-12-06", "end:2026-12-06",
			"start:2026-12-07", "end:2026-12-07",
			"start:2026-12-08", "end:2026-12-08",
			"start:2026-12-09", "end:2026-12-09",
		]);
	});

	it("skips a day that a mid-loop turn-on put at or before the new enabledSince", async () => {
		state.onDecide = () => {
			if (state.decideCalls === 1) state.setting.enabledSince = "2026-12-08";
		};
		const compose = composer();

		const report = await run(compose, poster());

		expect(report.days.map((entry) => entry.day)).toEqual(["2026-12-06", "2026-12-09"]);
	});

	it("makes no decide, compose or post call when every candidate is already handled", async () => {
		state.setting = setting({ lastHandledDay: "2026-12-09" });
		const compose = composer();
		const post = poster();

		const report = await run(compose, post);

		expect(report).toEqual({ days: [], stoppedBy: null });
		expect(state.decideCalls).toBe(0);
		expect(compose).not.toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
	});

	it("runs compose, claim and post in that order for a valid ping and logs nothing", async () => {
		state.setting = setting({ lastHandledDay: "2026-12-08" });

		await run(composer(), poster());

		expect(state.order).toEqual(["compose:2026-12-09", "claim:2026-12-09", "post:2026-12-09"]);
		expect(log).not.toHaveBeenCalled();
	});

	it("posts the checked ping unchanged", async () => {
		state.setting = setting({ lastHandledDay: "2026-12-08" });
		const post = poster();

		await run(composer(), post);

		expect(post).toHaveBeenCalledWith({ payload: payloadFor("2026-12-09") });
	});

	describe("a ping the contract's check refuses", () => {
		const refusingComposer = (badDays: string[]) =>
			vi.fn(async ({ day }: { day: string }) => {
				state.order.push(`compose:${day}`);
				const payload = payloadFor(day);
				return (badDays.includes(day) ? { ...payload, extraKey: 1 } : payload) as UsagePayload;
			});

		it("is never posted, its day is claimed, the report says refused and only the code is logged", async () => {
			const post = poster();

			const report = await run(refusingComposer(["2026-12-07"]), post);

			expect(report.days).toEqual([
				{ day: "2026-12-06", outcome: "sent" },
				{ day: "2026-12-07", outcome: "refused" },
				{ day: "2026-12-08", outcome: "sent" },
				{ day: "2026-12-09", outcome: "sent" },
			]);
			expect(state.order).toContain("claim:2026-12-07");
			expect(state.order).not.toContain("post:2026-12-07");
			expect(post).toHaveBeenCalledTimes(3);
			expect(log).toHaveBeenCalledTimes(1);
			expect(log).toHaveBeenCalledWith("telemetry: a ping was not sent: the check refused it (extra_field)");
		});

		it("is checked before its day is claimed, and the claim comes before any later day's compose", async () => {
			await run(refusingComposer(["2026-12-07"]), poster());

			expect(state.order.indexOf("compose:2026-12-07")).toBeLessThan(state.order.indexOf("claim:2026-12-07"));
			expect(state.order.indexOf("claim:2026-12-07")).toBeLessThan(state.order.indexOf("compose:2026-12-08"));
		});

		it("stops with claim-failed when claiming the refused day rejects", async () => {
			state.claimError = new Error("disk full");
			const post = poster();

			const report = await run(refusingComposer(["2026-12-06"]), post);

			expect(report).toEqual({ days: [], stoppedBy: "claim-failed" });
			expect(post).not.toHaveBeenCalled();
		});
	});

	describe("a listener refusal", () => {
		const refusingPoster = () =>
			vi.fn(async ({ payload }: { payload: UsagePayload }) => {
				state.order.push(`post:${payload.day}`);
				return { error: { code: "REJECTED" as const, message: "x", reason: "bad_value" as const } };
			});

		it("logs only its reason, and the day stays claimed and counted failed", async () => {
			state.setting = setting({ lastHandledDay: "2026-12-08" });

			const report = await run(composer(), refusingPoster());

			expect(report.days).toEqual([{ day: "2026-12-09", outcome: "failed" }]);
			expect(state.setting.lastHandledDay).toBe("2026-12-09");
			expect(log).toHaveBeenCalledTimes(1);
			expect(log).toHaveBeenCalledWith("telemetry: the listener refused a ping (bad_value)");
		});

		it("logs nothing for a REJECTED answer without a reason or for a TIMEOUT", async () => {
			state.setting = setting({ lastHandledDay: "2026-12-07" });
			const post = vi
				.fn()
				.mockResolvedValueOnce({ error: { code: "TIMEOUT", message: "slow" } })
				.mockResolvedValueOnce({ error: { code: "REJECTED", message: "The listener answered 503." } });

			const report = await run(composer(), post as never);

			expect(report.days.map((entry) => entry.outcome)).toEqual(["failed", "failed"]);
			expect(log).not.toHaveBeenCalled();
		});
	});

	describe("a version the contract does not accept", () => {
		const NOT_A_VERSION = "telemetry: pings were not sent: this AIDEMD's version is not a valid version number";

		it("stops before composing, claiming or posting, even with three due days, and logs one line", async () => {
			state.setting = setting({ lastHandledDay: "2026-12-06" });
			const compose = composer();
			const post = poster();

			const report = await run(compose, post, "unknown");

			expect(report).toEqual({ days: [], stoppedBy: "version-unknown" });
			expect(compose).not.toHaveBeenCalled();
			expect(post).not.toHaveBeenCalled();
			expect(state.order).toEqual([]);
			expect(state.setting.lastHandledDay).toBe("2026-12-06");
			expect(log).toHaveBeenCalledTimes(1);
			expect(log).toHaveBeenCalledWith(NOT_A_VERSION);
		});

		it("stops the same way for a version over 64 characters", async () => {
			const compose = composer();

			const report = await run(compose, poster(), "1.0.0-" + "a".repeat(59));

			expect(report).toEqual({ days: [], stoppedBy: "version-unknown" });
			expect(compose).not.toHaveBeenCalled();
			expect(log).toHaveBeenCalledWith(NOT_A_VERSION);
		});

		it("never logs the version itself", async () => {
			await run(composer(), poster(), "not-a-version-xyz");

			expect(log.mock.calls.flat().join(" ")).not.toContain("not-a-version-xyz");
		});

		it("still claims the due days as switched-off, logging nothing, when the setting is off", async () => {
			state.decideWith = () => ({ allowed: false, decidedBy: "setting-off" });
			const compose = composer();

			const report = await run(compose, poster(), "unknown");

			expect(report.stoppedBy).toBeNull();
			expect(report.days.map((entry) => entry.outcome)).toEqual(["switched-off", "switched-off", "switched-off", "switched-off"]);
			expect(compose).not.toHaveBeenCalled();
			expect(log).not.toHaveBeenCalled();
		});

		it("is not reached without an install id: that stop comes first", async () => {
			state.setting = setting({ installId: null });

			const report = await run(composer(), poster(), "unknown");

			expect(report).toEqual({ days: [], stoppedBy: "notice-not-shown" });
			expect(log).not.toHaveBeenCalled();
		});

		it("lets a valid version through", async () => {
			const report = await run(composer(), poster(), VERSION);

			expect(report.stoppedBy).toBeNull();
			expect(report.days).toHaveLength(4);
		});
	});

	it("logs to stderr by default", async () => {
		const write = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
		try {
			await sendPing({ today: TODAY, interactive: true, compose: composer() as never, post: poster() as never, version: "unknown" });

			expect(write).toHaveBeenCalledWith("telemetry: pings were not sent: this AIDEMD's version is not a valid version number\n");
		} finally {
			write.mockRestore();
		}
	});
});
