import { describe, expect, it } from "vitest";
import makeLiveness from "@/observer/page/__fixtures__/makeLiveness/index.js";
import describeLiveness from "./index.js";

const NOW = new Date(2026, 10, 25, 12, 0, 0);

describe("describeLiveness", () => {
	it("reads a working session as Working", () => {
		expect(describeLiveness({ liveness: makeLiveness({ state: "working", minutesQuiet: 1, now: NOW }), now: NOW })).toEqual({
			word: "Working",
			className: "run",
			icon: "run",
			stuck: false,
		});
	});

	it("reads a waiting session as Waiting on you", () => {
		expect(describeLiveness({ liveness: makeLiveness({ state: "waiting", minutesQuiet: 2, now: NOW }), now: NOW })).toEqual({
			word: "Waiting on you",
			className: "wait",
			icon: "wait",
			stuck: false,
		});
	});

	it("reads an ended session closed by its end hook as Closed by its end hook, however long ago it was active", () => {
		const liveness = makeLiveness({ state: "ended", minutesQuiet: 600, now: NOW, closedHow: "end_hook" });
		expect(describeLiveness({ liveness, now: NOW })).toEqual({
			word: "Closed by its end hook",
			className: "neutral",
			icon: "power",
			stuck: false,
		});
	});

	it("reads an ended session closed from another session as Closed from another session", () => {
		const liveness = makeLiveness({ state: "ended", minutesQuiet: 600, now: NOW, closedHow: "other_session" });
		expect(describeLiveness({ liveness, now: NOW })).toEqual({
			word: "Closed from another session",
			className: "neutral",
			icon: "power",
			stuck: false,
		});
	});

	it("reads a held open session as Held, waiting on its holder's short id", () => {
		const heldBy = [{ sessionId: "abcdef1234567890" }];
		expect(describeLiveness({ liveness: makeLiveness({ minutesQuiet: 1, now: NOW, heldBy }), now: NOW })).toEqual({
			word: "Held · waiting on abcdef12",
			className: "wait",
			icon: "wait",
			stuck: false,
		});
	});

	it("reads a holder named by its conversation id by that id's short form", () => {
		const heldBy = [{ claudeSessionId: "99887766-aaaa-bbbb" }];
		expect(describeLiveness({ liveness: makeLiveness({ now: NOW, heldBy }), now: NOW }).word).toBe("Held · waiting on 99887766");
	});

	it("reads more than one holder as the first plus a count", () => {
		const heldBy = [{ sessionId: "aaaaaaaa1" }, { claudeSessionId: "bbbbbbbb2" }, { sessionId: "cccccccc3" }];
		expect(describeLiveness({ liveness: makeLiveness({ now: NOW, heldBy }), now: NOW }).word).toBe("Held · waiting on aaaaaaaa +2");
	});

	it("does not read a held session as quiet-stuck however long it has been quiet", () => {
		const heldBy = [{ sessionId: "abcdef1234567890" }];
		const description = describeLiveness({ liveness: makeLiveness({ minutesQuiet: 90, now: NOW, heldBy }), now: NOW });
		expect(description.word).toBe("Held · waiting on abcdef12");
		expect(description.stuck).toBe(false);
	});

	it("reads an empty heldBy as not held", () => {
		expect(describeLiveness({ liveness: makeLiveness({ now: NOW, heldBy: [] }), now: NOW }).word).toBe("Working");
	});

	it("never reads an ended session as held", () => {
		const liveness = makeLiveness({ state: "ended", now: NOW, closedHow: "end_hook", heldBy: [{ sessionId: "abcdef1234567890" }] });
		expect(describeLiveness({ liveness, now: NOW }).word).toBe("Closed by its end hook");
	});

	it("reads an open session by its presence even when its transcript is closed", () => {
		const liveness = makeLiveness({ state: "waiting", now: NOW, transcriptClosed: true });
		expect(describeLiveness({ liveness, now: NOW }).word).toBe("Waiting on you");
	});

	it.each(["working", "waiting"] as const)("reads a %s session 20 minutes quiet as maybe stuck", (state) => {
		expect(describeLiveness({ liveness: makeLiveness({ state, minutesQuiet: 20, now: NOW }), now: NOW })).toEqual({
			word: "Quiet 20 min · maybe stuck",
			className: "neutral",
			icon: "idle",
			stuck: true,
		});
	});

	it("is not stuck at exactly the limit, and is one minute past it", () => {
		expect(describeLiveness({ liveness: makeLiveness({ minutesQuiet: 15, now: NOW }), now: NOW }).stuck).toBe(false);
		expect(describeLiveness({ liveness: makeLiveness({ minutesQuiet: 16, now: NOW }), now: NOW }).word).toBe("Quiet 16 min · maybe stuck");
	});

	it("counts the quiet minutes forward with the clock without a new liveness", () => {
		const liveness = makeLiveness({ minutesQuiet: 20, now: NOW });
		const later = new Date(NOW.getTime() + 5 * 60 * 1000);
		expect(describeLiveness({ liveness, now: NOW }).word).toBe("Quiet 20 min · maybe stuck");
		expect(describeLiveness({ liveness, now: later }).word).toBe("Quiet 25 min · maybe stuck");
	});

	it("turns a fresh working session stuck as the clock passes the limit", () => {
		const liveness = makeLiveness({ minutesQuiet: 10, now: NOW });
		const later = new Date(NOW.getTime() + 10 * 60 * 1000);
		expect(describeLiveness({ liveness, now: NOW }).word).toBe("Working");
		expect(describeLiveness({ liveness, now: later }).word).toBe("Quiet 20 min · maybe stuck");
	});

	it("never re-derives the state: a recorded waiting stays waiting however fresh", () => {
		expect(describeLiveness({ liveness: makeLiveness({ state: "waiting", now: NOW }), now: NOW }).word).toBe("Waiting on you");
	});

	it("reads a session with no activity time as not quiet", () => {
		const liveness = { state: "working" as const, lastActivityAt: null, quietMinutes: 0, maybeStuck: false, heldBy: null, transcriptClosed: false };
		expect(describeLiveness({ liveness, now: NOW }).word).toBe("Working");
	});
});
