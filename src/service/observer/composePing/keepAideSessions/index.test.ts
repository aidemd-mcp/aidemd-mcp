import { describe, it, expect } from "vitest";
import type { ObserverEvent } from "@/types/index.js";
import type { SessionEvents } from "@/service/telemetry/types/index.js";
import keepAideSessions from "./index.js";

function makeEvent({ seq, kind }: { seq: number; kind: string }): ObserverEvent {
	return { v: 2, ts: `2026-12-03T10:0${seq}:00.000Z`, sessionId: "s1", seq, pid: 1, kind } as ObserverEvent;
}

function makeSession({ sessionId = "s1", kinds }: { sessionId?: string; kinds: string[] }): SessionEvents {
	return { sessionId, events: kinds.map((kind, index) => makeEvent({ seq: index + 1, kind })) };
}

const kindsOf = (session: SessionEvents) => session.events.map((event) => event.kind);

describe("keepAideSessions", () => {
	it("drops a session with no orchestration_began", () => {
		const result = keepAideSessions({
			sessions: [makeSession({ kinds: ["started", "closed"] }), makeSession({ sessionId: "s2", kinds: ["session_started", "prompt"] })],
		});
		expect(result).toEqual([]);
	});

	it("keeps a session with an orchestration_began and removes the seven guard kinds", () => {
		const guard = ["started", "closed", "reopened", "halted", "halt_cleared", "cleared", "compacted"];
		const result = keepAideSessions({
			sessions: [makeSession({ kinds: [...guard, "orchestration_began", "phase_started", "folder_moved", "qa_verdict"] })],
		});
		expect(result).toHaveLength(1);
		expect(kindsOf(result[0])).toEqual(["orchestration_began", "phase_started", "folder_moved", "qa_verdict"]);
	});

	it("keeps the session id and only the session id and events", () => {
		const result = keepAideSessions({ sessions: [makeSession({ sessionId: "s9", kinds: ["orchestration_began"] })] });
		expect(Object.keys(result[0]).sort()).toEqual(["events", "sessionId"]);
		expect(result[0].sessionId).toBe("s9");
	});

	it("keeps only the aide sessions among several", () => {
		const result = keepAideSessions({
			sessions: [
				makeSession({ sessionId: "plain", kinds: ["started"] }),
				makeSession({ sessionId: "aide", kinds: ["started", "orchestration_began", "prompt"] }),
			],
		});
		expect(result.map((session) => session.sessionId)).toEqual(["aide"]);
	});
});
