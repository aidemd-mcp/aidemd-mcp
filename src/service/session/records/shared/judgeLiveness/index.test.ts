import { describe, it, expect } from "vitest";
import SESSION_QUIET_LIMIT_MS from "@/util/sessionQuietLimit/index.js";
import judgeLiveness from "@/service/session/records/shared/judgeLiveness/index.js";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { ObserverEvent } from "@/service/session/records/shared/schema/index.js";

const NOW = Date.parse("2026-11-25T12:00:00.000Z");
const MINUTE = 60 * 1000;

function msBefore(ms: number): string {
	return new Date(NOW - ms).toISOString();
}

function makeEvent(overrides: Partial<ObserverEvent> = {}): ObserverEvent {
	return {
		v: 2,
		ts: msBefore(0),
		sessionId: "20261125T090000000Z-aaaaaa",
		seq: 1,
		pid: 4242,
		kind: "release",
		version: "1.0.0",
		...overrides,
	} as ObserverEvent;
}

function makePresence(overrides: Partial<Presence> = {}): Presence {
	return {
		v: 1,
		claudeSessionId: "claude-aaaa",
		state: "working",
		at: msBefore(0),
		hookEvent: "PostToolUse",
		...overrides,
	};
}

function makeStatus(kind: "started" | "closed" | "reopened", seq: number, overrides: Record<string, unknown> = {}): ObserverEvent {
	const fields =
		kind === "started" ? { by: "hook" } : kind === "closed" ? { how: "end_hook" } : { by: "prompt" };
	return makeEvent({ seq, kind, ...fields, ...overrides } as Partial<ObserverEvent>);
}

function makeHold(kind: "halted" | "halt_cleared", seq: number): ObserverEvent {
	return makeEvent({ seq, kind, holders: [{ sessionId: "20261125T080000000Z-bbbbbb" }] } as Partial<ObserverEvent>);
}

const NONE = { events: [], presence: null, transcriptActivityAt: null, transcriptClosed: false, now: NOW };

describe("judgeLiveness: state", () => {
	it.each([
		{ name: "no status line at all is open and working", events: [], presence: null, state: "working" },
		{ name: "a started line is open", events: [makeStatus("started", 1)], presence: null, state: "working" },
		{
			name: "a started line with a waiting presence reads waiting",
			events: [makeStatus("started", 1)],
			presence: makePresence({ state: "waiting", hookEvent: "Stop" }),
			state: "waiting",
		},
		{
			name: "closed after started is ended",
			events: [makeStatus("started", 1), makeStatus("closed", 2)],
			presence: makePresence({ state: "working" }),
			state: "ended",
		},
		{
			name: "closed then a report then reopened is open",
			events: [makeStatus("started", 1), makeStatus("closed", 2), makeEvent({ seq: 3 }), makeStatus("reopened", 4)],
			presence: null,
			state: "working",
		},
		{
			name: "closed then a report is still ended",
			events: [makeStatus("started", 1), makeStatus("closed", 2), makeEvent({ seq: 3 })],
			presence: null,
			state: "ended",
		},
	])("$name", ({ events, presence, state }) => {
		expect(judgeLiveness({ ...NONE, events, presence }).state).toBe(state);
	});

	it("takes the newest status line by seq, wherever it sits in the array", () => {
		const liveness = judgeLiveness({ ...NONE, events: [makeStatus("reopened", 3), makeStatus("closed", 2)] });

		expect(liveness.state).toBe("working");
	});

	it("reports closedHow of the newest closed line", () => {
		const liveness = judgeLiveness({
			...NONE,
			events: [makeStatus("started", 1), makeStatus("closed", 2, { how: "other_session", bySessionId: "20261125T080000000Z-bbbbbb" })],
		});

		expect(liveness).toMatchObject({ state: "ended", closedHow: "other_session", heldBy: null });
	});

	it("reads a presence in state ended as open: only a closed line ends a session", () => {
		const liveness = judgeLiveness({ ...NONE, presence: makePresence({ state: "ended", hookEvent: "SessionEnd" }) });

		expect(liveness.state).toBe("working");
		expect("closedHow" in liveness).toBe(false);
	});

	it("passes transcriptClosed through as evidence and leaves the state open", () => {
		const liveness = judgeLiveness({ ...NONE, presence: makePresence({ state: "working" }), transcriptClosed: true });

		expect(liveness).toMatchObject({ state: "working", transcriptClosed: true });
	});

	it("passes transcriptClosed through on an ended session too", () => {
		const liveness = judgeLiveness({ ...NONE, events: [makeStatus("closed", 1)], transcriptClosed: true });

		expect(liveness).toMatchObject({ state: "ended", transcriptClosed: true });
	});

	it("is never maybe stuck once ended, however old", () => {
		const liveness = judgeLiveness({
			...NONE,
			presence: makePresence({ at: msBefore(SESSION_QUIET_LIMIT_MS * 3) }),
			events: [makeStatus("closed", 1, { ts: msBefore(SESSION_QUIET_LIMIT_MS * 3) })],
		});

		expect(liveness).toMatchObject({ state: "ended", maybeStuck: false });
	});

	it("omits closedHow from a session that is not ended", () => {
		expect("closedHow" in judgeLiveness(NONE)).toBe(false);
	});
});

describe("judgeLiveness: held by", () => {
	it("is null with no hold line", () => {
		expect(judgeLiveness(NONE).heldBy).toBeNull();
	});

	it("is the holders of the newest hold line when it is halted", () => {
		const liveness = judgeLiveness({ ...NONE, events: [makeHold("halted", 2)] });

		expect(liveness.heldBy).toEqual([{ sessionId: "20261125T080000000Z-bbbbbb" }]);
	});

	it("is cleared by a newer halt_cleared", () => {
		const liveness = judgeLiveness({ ...NONE, events: [makeHold("halted", 2), makeHold("halt_cleared", 3)] });

		expect(liveness.heldBy).toBeNull();
	});

	it("is held again by a halt newer than the clear", () => {
		const liveness = judgeLiveness({
			...NONE,
			events: [makeHold("halt_cleared", 3), makeHold("halted", 4), makeHold("halted", 1)],
		});

		expect(liveness.heldBy).not.toBeNull();
	});

	it("is null once the session is ended, whatever the hold says", () => {
		const liveness = judgeLiveness({ ...NONE, events: [makeHold("halted", 2), makeStatus("closed", 3)] });

		expect(liveness).toMatchObject({ state: "ended", heldBy: null });
	});
});

describe("judgeLiveness: quiet and maybe stuck", () => {
	it.each([
		{ name: "a v2 session", v: 2 },
		{ name: "a v1 session", v: 1 },
	])("$name with no presence is working forever and maybe stuck after 15 minutes", ({ v }) => {
		const events = [makeEvent({ v, ts: msBefore(SESSION_QUIET_LIMIT_MS + MINUTE) } as Partial<ObserverEvent>)];

		const liveness = judgeLiveness({ ...NONE, events });

		expect(liveness.state).toBe("working");
		expect(liveness.maybeStuck).toBe(true);
		expect(liveness.quietMinutes).toBe(16);
	});

	it("is not maybe stuck at exactly the quiet limit, and is just past it", () => {
		const atLimit = judgeLiveness({ ...NONE, events: [makeEvent({ ts: msBefore(SESSION_QUIET_LIMIT_MS) })] });
		const pastLimit = judgeLiveness({ ...NONE, events: [makeEvent({ ts: msBefore(SESSION_QUIET_LIMIT_MS + 1) })] });

		expect(atLimit.maybeStuck).toBe(false);
		expect(pastLimit.maybeStuck).toBe(true);
	});

	it("keeps quiet minutes on an ended session, and never marks it maybe stuck", () => {
		const liveness = judgeLiveness({
			...NONE,
			events: [makeEvent({ ts: msBefore(5 * 60 * MINUTE) }), makeStatus("closed", 2, { ts: msBefore(5 * 60 * MINUTE) })],
		});

		expect(liveness.state).toBe("ended");
		expect(liveness.maybeStuck).toBe(false);
		expect(liveness.quietMinutes).toBe(300);
	});

	it("a waiting presence goes maybe stuck by the same limit", () => {
		const liveness = judgeLiveness({
			...NONE,
			presence: makePresence({ state: "waiting", at: msBefore(20 * MINUTE) }),
		});

		expect(liveness.state).toBe("waiting");
		expect(liveness.maybeStuck).toBe(true);
	});

	it("floors quiet minutes", () => {
		const liveness = judgeLiveness({ ...NONE, events: [makeEvent({ ts: msBefore(2 * MINUTE + 59_999) })] });

		expect(liveness.quietMinutes).toBe(2);
	});

	it("reads no quiet time from the future", () => {
		const liveness = judgeLiveness({ ...NONE, events: [makeEvent({ ts: msBefore(-5 * MINUTE) })] });

		expect(liveness.quietMinutes).toBe(0);
		expect(liveness.maybeStuck).toBe(false);
	});

	it("has no last activity and 0 quiet minutes when there is no source at all", () => {
		const liveness = judgeLiveness(NONE);

		expect(liveness.lastActivityAt).toBeNull();
		expect(liveness.quietMinutes).toBe(0);
		expect(liveness.maybeStuck).toBe(false);
	});
});

describe("judgeLiveness: last activity", () => {
	const presenceAt = msBefore(10 * MINUTE);
	const transcriptAt = msBefore(4 * MINUTE);
	const eventAt = msBefore(7 * MINUTE);

	it.each([
		{ name: "the transcript write", presence: presenceAt, transcript: transcriptAt, event: eventAt, expected: transcriptAt },
		{ name: "the event time", presence: presenceAt, transcript: msBefore(30 * MINUTE), event: msBefore(2 * MINUTE), expected: msBefore(2 * MINUTE) },
		{ name: "the presence time", presence: msBefore(MINUTE), transcript: transcriptAt, event: eventAt, expected: msBefore(MINUTE) },
	])("picks $name when it is the newest of the three", ({ presence, transcript, event, expected }) => {
		const liveness = judgeLiveness({
			events: [makeEvent({ ts: event })],
			presence: makePresence({ at: presence }),
			transcriptActivityAt: transcript,
			transcriptClosed: false,
			now: NOW,
		});

		expect(liveness.lastActivityAt).toBe(expected);
	});

	it("takes the newest event, wherever it sits in the array", () => {
		const liveness = judgeLiveness({
			...NONE,
			events: [makeEvent({ seq: 2, ts: msBefore(MINUTE) }), makeEvent({ seq: 1, ts: msBefore(9 * MINUTE) })],
		});

		expect(liveness.lastActivityAt).toBe(msBefore(MINUTE));
	});

	it("a move newer than every report sets last activity and clears maybe stuck, with no presence", () => {
		const reportAt = msBefore(SESSION_QUIET_LIMIT_MS + 5 * MINUTE);
		const moveAt = msBefore(MINUTE);

		const liveness = judgeLiveness({
			...NONE,
			events: [
				makeEvent({ seq: 1, ts: reportAt }),
				makeEvent({ seq: 2, ts: moveAt, kind: "folder_moved", from: "src/a", to: "src/b" } as Partial<ObserverEvent>),
			],
		});

		expect(liveness.lastActivityAt).toBe(moveAt);
		expect(liveness.maybeStuck).toBe(false);
	});

	it.each([
		{ name: "the move", presenceAt: msBefore(8 * MINUTE), moveAt: msBefore(3 * MINUTE), expected: msBefore(3 * MINUTE) },
		{ name: "the presence", presenceAt: msBefore(MINUTE), moveAt: msBefore(6 * MINUTE), expected: msBefore(MINUTE) },
	])("with a presence, $name wins when it is the newest", ({ presenceAt, moveAt, expected }) => {
		const liveness = judgeLiveness({
			...NONE,
			presence: makePresence({ at: presenceAt }),
			events: [makeEvent({ ts: moveAt, kind: "folder_moved", from: "src/a", to: "src/b" } as Partial<ObserverEvent>)],
		});

		expect(liveness.lastActivityAt).toBe(expected);
	});

	it("uses only the sources that exist", () => {
		const liveness = judgeLiveness({ ...NONE, transcriptActivityAt: transcriptAt });

		expect(liveness.lastActivityAt).toBe(transcriptAt);
		expect(liveness.quietMinutes).toBe(4);
	});
});
