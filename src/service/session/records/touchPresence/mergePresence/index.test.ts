import { describe, it, expect } from "vitest";
import mergePresence from "./index.js";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { TouchPresenceInput } from "@/service/session/records/types/index.js";

const CLAUDE = "claude-aaaa";
const OBSERVER = "20261125T100000000Z-abc123";
const LATER = "20261125T110000000Z-fff999";

function makeInput(overrides: Partial<TouchPresenceInput> = {}): TouchPresenceInput {
	return {
		projectRoot: "/repo",
		claudeSessionId: CLAUDE,
		hookEvent: "UserPromptSubmit",
		state: "working",
		at: "2026-11-25T10:00:10.000Z",
		...overrides,
	};
}

function makePresence(overrides: Partial<Presence> = {}): Presence {
	return {
		v: 1,
		claudeSessionId: CLAUDE,
		state: "waiting",
		at: "2026-11-25T10:00:00.000Z",
		hookEvent: "Stop",
		...overrides,
	};
}

describe("mergePresence", () => {
	it("builds a fresh record when none exists, omitting absent keys", () => {
		const merged = mergePresence({ existing: null, next: makeInput() });

		expect(merged).toEqual({
			v: 1,
			claudeSessionId: CLAUDE,
			state: "working",
			at: "2026-11-25T10:00:10.000Z",
			hookEvent: "UserPromptSubmit",
		});
		expect(Object.keys(merged)).not.toContain("sessionId");
		expect(Object.keys(merged)).not.toContain("transcriptPath");
	});

	it("lets a newer call replace state, time and hook", () => {
		const merged = mergePresence({ existing: makePresence(), next: makeInput() });

		expect(merged).toMatchObject({ state: "working", at: "2026-11-25T10:00:10.000Z", hookEvent: "UserPromptSubmit" });
	});

	it("keeps the existing state when the existing record is newer, but fills a missing link and transcript", () => {
		const existing = makePresence({ at: "2026-11-25T10:00:30.000Z" });
		const merged = mergePresence({
			existing,
			next: makeInput({ linkSessionId: OBSERVER, transcriptPath: "/t/a.jsonl" }),
		});

		expect(merged).toEqual({ ...existing, sessionId: OBSERVER, transcriptPath: "/t/a.jsonl" });
	});

	it("keeps a newer existing record's state and transcript but gains the call's newer link", () => {
		const existing = makePresence({
			at: "2026-11-25T10:00:30.000Z",
			sessionId: OBSERVER,
			transcriptPath: "/t/old.jsonl",
		});
		const merged = mergePresence({
			existing,
			next: makeInput({ linkSessionId: LATER, transcriptPath: "/t/new.jsonl" }),
		});

		expect(merged).toEqual({ ...existing, sessionId: LATER, earlierSessionIds: [OBSERVER] });
	});

	it("keeps the old link and transcript path when a newer call lacks them", () => {
		const merged = mergePresence({
			existing: makePresence({ sessionId: OBSERVER, transcriptPath: "/t/a.jsonl" }),
			next: makeInput(),
		});

		expect(merged.sessionId).toBe(OBSERVER);
		expect(merged.transcriptPath).toBe("/t/a.jsonl");
	});

	it("takes a new link and transcript path from a newer call", () => {
		const merged = mergePresence({
			existing: makePresence({ sessionId: OBSERVER, transcriptPath: "/t/a.jsonl" }),
			next: makeInput({ linkSessionId: "20261125T110000000Z-fff999", transcriptPath: "/t/b.jsonl" }),
		});

		expect(merged.sessionId).toBe(LATER);
		expect(merged.transcriptPath).toBe("/t/b.jsonl");
	});

	it("keeps the old link in earlierSessionIds when relinked A to B", () => {
		const merged = mergePresence({
			existing: makePresence({ sessionId: OBSERVER }),
			next: makeInput({ linkSessionId: LATER }),
		});

		expect(merged.sessionId).toBe(LATER);
		expect(merged.earlierSessionIds).toEqual([OBSERVER]);
	});

	it("makes the latest link current even when it sorts before the stored one, and keeps every earlier link", () => {
		const merged = mergePresence({
			existing: makePresence({ sessionId: LATER, earlierSessionIds: [OBSERVER], at: "2026-11-25T10:00:30.000Z" }),
			next: makeInput({ linkSessionId: OBSERVER }),
		});

		expect(merged.sessionId).toBe(OBSERVER);
		expect(merged.earlierSessionIds).toEqual([LATER]);
	});

	it("keeps the links exactly as stored when no link arrives, without re-picking the largest", () => {
		const existing = makePresence({ sessionId: OBSERVER, earlierSessionIds: [LATER] });

		const merged = mergePresence({ existing, next: makeInput() });

		expect(merged.sessionId).toBe(OBSERVER);
		expect(merged.earlierSessionIds).toEqual([LATER]);
	});

	it("never lists the new current link among the earlier ones", () => {
		const merged = mergePresence({
			existing: makePresence({ sessionId: OBSERVER, earlierSessionIds: [LATER] }),
			next: makeInput({ linkSessionId: LATER }),
		});

		expect(merged.sessionId).toBe(LATER);
		expect(merged.earlierSessionIds).toEqual([OBSERVER]);
	});

	it("keeps the key order of the presence shape, with the links before the state", () => {
		const merged = mergePresence({
			existing: makePresence({ at: "2026-11-25T10:00:30.000Z", transcriptPath: "/t/a.jsonl", claudePid: 7 }),
			next: makeInput({ linkSessionId: OBSERVER }),
		});

		expect(Object.keys(merged)).toEqual([
			"v",
			"claudeSessionId",
			"sessionId",
			"state",
			"at",
			"hookEvent",
			"transcriptPath",
			"claudePid",
		]);
	});

	it("replaces the stored Claude process id with a newer call's, and keeps it when the call has none", () => {
		const existing = makePresence({ claudePid: 4242 });

		expect(mergePresence({ existing, next: makeInput({ claudePid: 5151 }) }).claudePid).toBe(5151);
		expect(mergePresence({ existing, next: makeInput() }).claudePid).toBe(4242);
	});

	it("keeps a newer stored record's process id and fills a missing one from the call", () => {
		const newer = "2026-11-25T10:00:30.000Z";

		expect(mergePresence({ existing: makePresence({ at: newer, claudePid: 4242 }), next: makeInput({ claudePid: 5151 }) }).claudePid).toBe(4242);
		expect(mergePresence({ existing: makePresence({ at: newer }), next: makeInput({ claudePid: 5151 }) }).claudePid).toBe(5151);
	});

	it("changes nothing about the links when the same link arrives again", () => {
		const existing = makePresence({ sessionId: LATER, earlierSessionIds: [OBSERVER] });
		const merged = mergePresence({ existing, next: makeInput({ linkSessionId: LATER }) });

		expect(merged.sessionId).toBe(LATER);
		expect(merged.earlierSessionIds).toEqual([OBSERVER]);
	});

	it("omits earlierSessionIds when there is only one link", () => {
		const merged = mergePresence({ existing: null, next: makeInput({ linkSessionId: OBSERVER }) });

		expect(Object.keys(merged)).not.toContain("earlierSessionIds");
	});

	it("keeps the newest 100 earlier links when over the cap", () => {
		const earlier = Array.from({ length: 100 }, (_, i) => `20261101T100000000Z-a${String(i).padStart(5, "0")}`);
		const merged = mergePresence({
			existing: makePresence({ sessionId: OBSERVER, earlierSessionIds: earlier }),
			next: makeInput({ linkSessionId: LATER }),
		});

		expect(merged.sessionId).toBe(LATER);
		expect(merged.earlierSessionIds).toHaveLength(100);
		expect(merged.earlierSessionIds?.[99]).toBe(OBSERVER);
		expect(merged.earlierSessionIds).not.toContain(earlier[0]);
	});

	it("treats an equal time as the new call winning", () => {
		const merged = mergePresence({
			existing: makePresence({ at: "2026-11-25T10:00:10.000Z" }),
			next: makeInput(),
		});

		expect(merged.state).toBe("working");
	});
});
