import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { ObserverEvent } from "@/service/session/records/shared/schema/index.js";
import type { Conversation } from "@/service/session/records/types/index.js";
import judgeConversation from "./index.js";

const ID = "claude-aaaa";
const SESSION_A = "20261125T090000000Z-aaaaaa";
const SESSION_B = "20261125T091000000Z-bbbbbb";
const NOW = Date.parse("2026-11-25T12:00:00.000Z");

let appData: string;

function makePresence(overrides: Partial<Presence> = {}): Presence {
	return {
		v: 1,
		claudeSessionId: ID,
		state: "working",
		at: "2026-11-25T11:50:00.000Z",
		hookEvent: "PostToolUse",
		...overrides,
	};
}

function makeConversation(presence: Presence | null, sessionIds: string[] = []): Conversation {
	return {
		sessionIds,
		claudeSessionIds: presence === null ? [] : [presence.claudeSessionId],
		presences: presence === null ? [] : [presence],
	};
}

function makeClosed(sessionId: string, how: "end_hook" | "other_session" = "end_hook"): ObserverEvent {
	return {
		v: 2,
		ts: "2026-11-25T11:55:00.000Z",
		sessionId,
		seq: 5,
		pid: 1,
		kind: "closed",
		how,
		...(how === "other_session" ? { bySessionId: SESSION_B } : {}),
	} as ObserverEvent;
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-judge-conversation-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("judgeConversation", () => {
	it("counts the newest presence's transcript write as activity", async () => {
		const transcript = path.join(appData, "transcript.jsonl");
		await writeFile(transcript, "", "utf-8");
		const written = new Date("2026-11-25T11:58:00.000Z");
		await utimes(transcript, written, written);

		const liveness = await judgeConversation({
			conversation: makeConversation(makePresence({ transcriptPath: transcript })),
			events: [],
			now: NOW,
		});

		expect(liveness.lastActivityAt).toBe(written.toISOString());
		expect(liveness.quietMinutes).toBe(2);
	});

	it("ends the conversation on the session's newest closed line, with how it closed", async () => {
		const liveness = await judgeConversation({
			conversation: makeConversation(makePresence({ sessionId: SESSION_A }), [SESSION_A]),
			events: [makeClosed(SESSION_A, "other_session")],
			now: NOW,
		});

		expect(liveness).toMatchObject({ state: "ended", closedHow: "other_session" });
	});

	it("reads an old ended mark on disk as nothing: the session stays open", async () => {
		const marks = path.join(appData, "aidemd", "alpha-3f9a2c", "ended");
		await mkdir(marks, { recursive: true });
		await writeFile(
			path.join(marks, `${ID}.json`),
			JSON.stringify({ v: 1, claudeSessionId: ID, endedAt: "2026-11-25T11:55:00.000Z", endedBy: "user" }),
		);

		const liveness = await judgeConversation({
			conversation: makeConversation(makePresence()),
			events: [],
			now: NOW,
		});

		expect(liveness.state).toBe("working");
	});

	it("lets the presence with the newest `at` of two Claude ids speak", async () => {
		const older = makePresence({ claudeSessionId: "claude-old", state: "working", at: "2026-11-25T11:00:00.000Z" });
		const newer = makePresence({
			claudeSessionId: "claude-new",
			state: "waiting",
			at: "2026-11-25T11:30:00.000Z",
			hookEvent: "Stop",
		});

		const liveness = await judgeConversation({
			conversation: { sessionIds: [SESSION_A], claudeSessionIds: ["claude-new", "claude-old"], presences: [older, newer] },
			events: [],
			now: NOW,
		});

		expect(liveness.state).toBe("waiting");
	});

	it("passes a presence whose transcript ends in its own closing record as evidence only, writing nothing", async () => {
		const transcript = path.join(appData, "transcript.jsonl");
		await writeFile(
			transcript,
			`${JSON.stringify({ type: "user", sessionId: ID })}\n${JSON.stringify({ type: "cost-state", sessionId: ID })}\n`,
		);
		const filesBefore = await readdir(appData, { recursive: true });

		const liveness = await judgeConversation({
			conversation: makeConversation(makePresence({ transcriptPath: transcript })),
			events: [],
			now: NOW,
		});

		expect(liveness).toMatchObject({ state: "working", transcriptClosed: true });
		expect(await readdir(appData, { recursive: true })).toEqual(filesBefore);
	});

	it("treats a missing transcript as absent", async () => {
		const liveness = await judgeConversation({
			conversation: makeConversation(makePresence({ transcriptPath: path.join(appData, "gone.jsonl") })),
			events: [],
			now: NOW,
		});

		expect(liveness).toMatchObject({ state: "working", transcriptClosed: false });
		expect(liveness.lastActivityAt).toBe("2026-11-25T11:50:00.000Z");
	});

	it("judges a conversation with no presence as working", async () => {
		const liveness = await judgeConversation({
			conversation: { sessionIds: [SESSION_A], claudeSessionIds: [], presences: [] },
			events: [],
			now: NOW,
		});

		expect(liveness).toMatchObject({ state: "working", lastActivityAt: null });
	});
});
