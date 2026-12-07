import { describe, it, expect } from "vitest";
import type { ObserverEvent } from "@/types/index.js";
import type { SessionLog } from "@/service/session/records/types/index.js";
import dedupeSessions from "./index.js";

function makeEvent({ seq, kind = "prompt", sessionId = "s1" }: { seq: number; kind?: string; sessionId?: string }): ObserverEvent {
	return {
		v: 2,
		ts: `2026-12-03T10:0${seq}:00.000Z`,
		sessionId,
		seq,
		pid: 1,
		kind,
		text: "secret prompt",
	} as ObserverEvent;
}

function makeLog({
	sessionId = "s1",
	events = [],
	unreadable = false,
}: {
	sessionId?: string;
	events?: ObserverEvent[];
	unreadable?: boolean;
}): SessionLog {
	return {
		sessionId,
		started: null,
		events,
		skippedLines: 2,
		liveness: { state: "ended", lastActivityAt: null, quietMinutes: 0, maybeStuck: false, heldBy: null, transcriptClosed: false },
		unreadable,
	};
}

const projectsOf = (...projects: SessionLog[][]) => projects;

const seqs = (events: ObserverEvent[]) => events.map((event) => event.seq);

describe("dedupeSessions", () => {
	it("unites one session split across a live and an archived log, each seq once and in order", () => {
		const live = makeLog({ events: [1, 2, 3, 4].map((seq) => makeEvent({ seq })) });
		const archived = makeLog({ events: [3, 4, 5, 6].map((seq) => makeEvent({ seq })) });
		const result = dedupeSessions({ projects: [[archived, live]] });
		expect(result).toHaveLength(1);
		expect(seqs(result[0].events)).toEqual([1, 2, 3, 4, 5, 6]);
	});

	it("does not double a log handed twice", () => {
		const log = makeLog({ events: [1, 2].map((seq) => makeEvent({ seq })) });
		const result = dedupeSessions({ projects: [[log, log]] });
		expect(result).toHaveLength(1);
		expect(seqs(result[0].events)).toEqual([1, 2]);
	});

	it("keeps two different sessions apart", () => {
		const result = dedupeSessions({
			projects: [[
				makeLog({ sessionId: "s1", events: [makeEvent({ seq: 1, sessionId: "s1" })] }),
				makeLog({ sessionId: "s2", events: [makeEvent({ seq: 1, sessionId: "s2" })] }),
			]],
		});
		expect(result.map((session) => session.sessionId).sort()).toEqual(["s1", "s2"]);
	});

	it("takes the readable events when an unreadable log shares the id", () => {
		const result = dedupeSessions({
			projects: [[makeLog({ unreadable: true }), makeLog({ events: [makeEvent({ seq: 1 })] })]],
		});
		expect(result).toHaveLength(1);
		expect(seqs(result[0].events)).toEqual([1]);
	});

	it("drops an unreadable log that stands alone", () => {
		expect(dedupeSessions({ projects: [[makeLog({ unreadable: true })]] })).toEqual([]);
	});

	it("returns objects with exactly the keys sessionId, project and events", () => {
		const result = dedupeSessions({ projects: [[makeLog({ events: [makeEvent({ seq: 1 })] })]] });
		expect(Object.keys(result[0]).sort()).toEqual(["events", "project", "sessionId"]);
	});

	it("gives a session split across a live and an archived log of one project that project's index", () => {
		const live = makeLog({ events: [1, 2].map((seq) => makeEvent({ seq })) });
		const archived = makeLog({ events: [3, 4].map((seq) => makeEvent({ seq })) });
		const result = dedupeSessions({ projects: projectsOf([makeLog({ sessionId: "other", events: [makeEvent({ seq: 1, sessionId: "other" })] })], [live, archived]) });
		expect(result.find((session) => session.sessionId === "s1")?.project).toBe(1);
		expect(result.find((session) => session.sessionId === "other")?.project).toBe(0);
	});

	it("attributes a session to the project whose log holds its lowest seq, not the first project met", () => {
		const later = makeLog({ events: [makeEvent({ seq: 5 })] });
		const earlier = makeLog({ events: [makeEvent({ seq: 2 })] });
		const result = dedupeSessions({ projects: projectsOf([later], [earlier]) });
		expect(result).toHaveLength(1);
		expect(result[0].project).toBe(1);
		expect(seqs(result[0].events)).toEqual([2, 5]);
	});

	it("lets the first project met win a tie on the lowest seq", () => {
		const first = makeLog({ events: [makeEvent({ seq: 1 })] });
		const second = makeLog({ events: [makeEvent({ seq: 1 })] });
		expect(dedupeSessions({ projects: projectsOf([first], [second]) })[0].project).toBe(0);
	});
});
