import { describe, expect, it } from "vitest";
import type { ObserverEvent } from "@/types/index.js";
import type { HeldSession } from "../../types/index.js";
import pickReportedLocation from "./index.js";

function makeStarted({
	sessionId,
	ts,
	kanbanTag,
}: {
	sessionId: string;
	ts: string;
	kanbanTag?: string;
}): ObserverEvent {
	return {
		v: 2,
		ts,
		sessionId,
		seq: 1,
		pid: 4242,
		kind: "orchestration_began",
		...(kanbanTag !== undefined ? { kanbanTag } : {}),
	};
}

function makeSession({ sessionId, events }: { sessionId: string; events: ObserverEvent[] }): HeldSession {
	return { projectKey: "p-aaaaaa", sessionId, events };
}

describe("pickReportedLocation", () => {
	it("takes the newest orchestration_began over older sessions", () => {
		const sessions = [
			makeSession({
				sessionId: "old",
				events: [makeStarted({ sessionId: "old", ts: "2026-01-01T00:00:00.000Z", kanbanTag: "old-tag" })],
			}),
			makeSession({
				sessionId: "new",
				events: [makeStarted({ sessionId: "new", ts: "2026-02-01T00:00:00.000Z", kanbanTag: "new-tag" })],
			}),
		];

		expect(pickReportedLocation({ sessions })).toEqual({ kanbanTag: "new-tag" });
	});

	it("never fills a missing kanbanTag from an older session", () => {
		const sessions = [
			makeSession({
				sessionId: "old",
				events: [makeStarted({ sessionId: "old", ts: "2026-01-01T00:00:00.000Z", kanbanTag: "old-tag" })],
			}),
			makeSession({
				sessionId: "new",
				events: [makeStarted({ sessionId: "new", ts: "2026-02-01T00:00:00.000Z" })],
			}),
		];

		const result = pickReportedLocation({ sessions });

		expect(result).toEqual({});
		expect(result).not.toHaveProperty("kanbanTag");
	});

	it("returns an empty location when the newest orchestration_began reported nothing", () => {
		const sessions = [makeSession({ sessionId: "a", events: [makeStarted({ sessionId: "a", ts: "2026-01-01T00:00:00.000Z" })] })];

		expect(pickReportedLocation({ sessions })).toEqual({});
	});

	it("returns null with no sessions or no orchestration_began", () => {
		const prompt: ObserverEvent = { v: 1, ts: "2026-01-01T00:00:00.000Z", sessionId: "a", seq: 1, pid: 1, kind: "prompt", text: "hi" };

		expect(pickReportedLocation({ sessions: [] })).toBeNull();
		expect(pickReportedLocation({ sessions: [makeSession({ sessionId: "a", events: [prompt] })] })).toBeNull();
	});

	it("gives none for a log whose only start record is an old session_started line", () => {
		const old = { v: 1, ts: "2026-01-01T00:00:00.000Z", sessionId: "a", seq: 1, pid: 1, kind: "session_started", kanbanTag: "old-tag" } as unknown as ObserverEvent;

		expect(pickReportedLocation({ sessions: [makeSession({ sessionId: "a", events: [old] })] })).toBeNull();
	});
});
