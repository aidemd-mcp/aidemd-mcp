import { describe, expect, it } from "vitest";
import type { ObserverEvent } from "@/types/index.js";
import findLinkedSlugs from "./index.js";

function event(fields: Record<string, unknown>): ObserverEvent {
	return { v: 1, ts: "2026-11-23T10:00:00.000Z", pid: 1, seq: 1, ...fields } as ObserverEvent;
}

describe("findLinkedSlugs", () => {
	it("collects the slugs of the focused session's task events, begun or moved", () => {
		const events = [
			event({ kind: "task", sessionId: "s1", slug: "a", action: "begin" }),
			event({ kind: "task", sessionId: "s1", slug: "b", action: "move", status: "done" }),
			event({ kind: "task", sessionId: "s2", slug: "c", action: "begin" }),
			event({ kind: "prompt", sessionId: "s1", text: "go" }),
		];
		expect([...findLinkedSlugs({ events, focus: "s1" })].sort()).toEqual(["a", "b"]);
	});

	it("links the slugs of the focused session's plan and archive reports, not another session's", () => {
		const events = [
			event({ kind: "task", sessionId: "s1", slug: "p", action: "plan" }),
			event({ kind: "task", sessionId: "s1", slug: "r", action: "archive" }),
			event({ kind: "task", sessionId: "s2", slug: "x", action: "plan" }),
			event({ kind: "task", sessionId: "s2", slug: "y", action: "archive" }),
		];
		expect([...findLinkedSlugs({ events, focus: "s1" })].sort()).toEqual(["p", "r"]);
	});

	it("is empty when the session reported no task", () => {
		expect(findLinkedSlugs({ events: [], focus: "s1" }).size).toBe(0);
	});
});
