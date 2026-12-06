import { describe, expect, it } from "vitest";
import formatVerdict from "./index.js";
import type { DescribedHolder } from "@/tools/session/shared/types/index.js";

function makeHolder(overrides: Partial<DescribedHolder> = {}): DescribedHolder {
	return {
		ref: { sessionId: "log-a" },
		logId: "log-a",
		claudeSessionIds: [],
		liveness: {
			state: "working",
			lastActivityAt: "2026-12-06T10:00:00.000Z",
			quietMinutes: 0,
			maybeStuck: false,
			heldBy: null,
			transcriptClosed: false,
		},
		pipeline: "feature",
		phase: "build",
		...overrides,
	};
}

describe("formatVerdict", () => {
	it("says clean", () => {
		expect(formatVerdict({ verdict: { verdict: "clean" }, holders: [] })).toBe(
			"clean: no other session of this project is open",
		);
	});

	it("says ERROR with the cause", () => {
		expect(formatVerdict({ verdict: { verdict: "error", cause: "read-failed: nope" }, holders: [] })).toBe(
			"ERROR: the session records could not be read (read-failed: nope); the check did not run",
		);
	});

	it("names every holder in the HALT and gives the instructions", () => {
		const first = makeHolder();
		const second = makeHolder({
			ref: { sessionId: "log-b" },
			logId: "log-b",
			liveness: { ...first.liveness, state: "waiting", lastActivityAt: null },
			pipeline: null,
			phase: null,
		});
		const text = formatVerdict({ verdict: { verdict: "halt", holders: [first, second] }, holders: [first, second] });

		expect(text).toContain("HALT: this session is started and open, and another session of this project is open: ");
		expect(text).toContain("log-a (session): working, last activity 2026-12-06T10:00:00.000Z, pipeline feature, phase build");
		expect(text).toContain("log-b (session): waiting on the user, last activity unknown, pipeline none, phase none");
		expect(text).toContain(" | ");
		expect(text).toContain("One of the two must be closed before work continues in either.");
		expect(text).toContain("Do not call aide_orchestration_begin again; tell the user, wait, and keep reporting with aide_session_event.");
	});

	it("says quiet minutes and maybe stuck for a quiet holder", () => {
		const holder = makeHolder({ liveness: { ...makeHolder().liveness, quietMinutes: 42, maybeStuck: true } });
		const text = formatVerdict({ verdict: { verdict: "halt", holders: [holder] }, holders: [holder] });
		expect(text).toContain("log-a (session): quiet 42 min, maybe stuck, last activity");
	});

	it("names a presence-only holder as a conversation", () => {
		const holder = makeHolder({ ref: { claudeSessionId: "claude-9" }, logId: null, pipeline: null, phase: null });
		const text = formatVerdict({ verdict: { verdict: "halt", holders: [holder] }, holders: [holder] });
		expect(text).toContain("claude-9 (conversation): working");
	});

	it("adds that its transcript shows it finished", () => {
		const holder = makeHolder({ liveness: { ...makeHolder().liveness, transcriptClosed: true } });
		const text = formatVerdict({ verdict: { verdict: "halt", holders: [holder] }, holders: [holder] });
		expect(text).toContain("phase build, its transcript shows it finished");
	});
});
