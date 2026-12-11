import { describe, expect, it } from "vitest";
import type { ObserverEvent } from "@/types/index.js";
import findPreviousColumn from "./index.js";

type TaskEvent = Extract<ObserverEvent, { kind: "task" }>;

function task({
	seq,
	ts,
	status,
	slug = "t",
	sessionId = "s1",
	action = "move",
}: {
	seq: number;
	ts: string;
	status?: Extract<TaskEvent["status"], string>;
	slug?: string;
	sessionId?: string;
	action?: TaskEvent["action"];
}): TaskEvent {
	return { v: 1, ts, sessionId, pid: 1, seq, kind: "task", slug, action, ...(status === undefined ? {} : { status }) };
}

describe("findPreviousColumn", () => {
	it("is the label of the newest earlier move of the slug", () => {
		const current = task({ seq: 3, ts: "2026-01-01T12:00:00.000Z", status: "done" });
		const events = [
			task({ seq: 1, ts: "2026-01-01T10:00:00.000Z", status: "todo" }),
			task({ seq: 2, ts: "2026-01-01T11:00:00.000Z", status: "in-progress" }),
			current,
		];
		expect(findPreviousColumn({ event: current, events })).toBe("In Progress");
	});

	it("skips an earlier begin that carries no status, and a move of another slug or a later time", () => {
		const current = task({ seq: 3, ts: "2026-01-01T12:00:00.000Z", status: "done" });
		const events = [
			task({ seq: 1, ts: "2026-01-01T10:00:00.000Z", status: "todo" }),
			task({ seq: 2, ts: "2026-01-01T11:00:00.000Z", action: "begin" }),
			task({ seq: 4, ts: "2026-01-01T11:30:00.000Z", status: "backlog", slug: "other" }),
			task({ seq: 5, ts: "2026-01-01T13:00:00.000Z", status: "backlog" }),
			current,
		];
		expect(findPreviousColumn({ event: current, events })).toBe("Todo");
	});

	it("is null when no earlier move exists, and orders equal times by seq within a session", () => {
		const current = task({ seq: 2, ts: "2026-01-01T12:00:00.000Z", status: "done" });
		const sameInstantLater = task({ seq: 3, ts: "2026-01-01T12:00:00.000Z", status: "backlog" });
		const sameInstantOtherSession = task({ seq: 1, ts: "2026-01-01T12:00:00.000Z", status: "todo", sessionId: "s2" });
		expect(findPreviousColumn({ event: current, events: [current, sameInstantLater, sameInstantOtherSession] })).toBeNull();
		expect(findPreviousColumn({ event: sameInstantLater, events: [current, sameInstantLater] })).toBe("Done");
	});
});
