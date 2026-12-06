import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import type { ObserverEvent } from "@/service/session/records/shared/schema/index.js";
import readLiveness from "./index.js";

const KEY = "alpha-3f9a2c";
const SESSION_A = "20261125T090000000Z-aaaaaa";
const SESSION_B = "20261125T091000000Z-bbbbbb";
const SESSION_OTHER = "20261125T092000000Z-cccccc";
const NOW = Date.parse("2026-11-25T12:00:00.000Z");

let appData: string;

function makeEvent(sessionId: string, ts: string): ObserverEvent {
	return { v: 2, ts, sessionId, seq: 1, pid: 1, kind: "release", version: "1.0.0" } as ObserverEvent;
}

async function putPresence(claudeSessionId: string, fields: Record<string, unknown> = {}): Promise<void> {
	const file = resolvePresenceFile({ projectKey: KEY, claudeSessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(
		file,
		JSON.stringify({
			v: 1,
			claudeSessionId,
			state: "working",
			at: "2026-11-25T11:50:00.000Z",
			hookEvent: "PostToolUse",
			...fields,
		}),
	);
}

/** A log file on disk (empty), live or archived, so a conversation naming it is linked. */
async function putLog(sessionId: string, where: "live" | "archived" = "live"): Promise<void> {
	const file =
		where === "live" ? resolveSessionLog({ projectKey: KEY, sessionId }) : resolveArchivedLog({ projectKey: KEY, sessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, "");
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
		...(how === "other_session" ? { bySessionId: SESSION_OTHER } : {}),
	} as ObserverEvent;
}

function ask(...sessionIds: string[]): { sessionId: string; events: ObserverEvent[] }[] {
	return sessionIds.map((sessionId) => ({ sessionId, events: [] }));
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-read-liveness-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("readLiveness", () => {
	it("judges a session with no presence and no mark as working, and reports no unlinked", async () => {
		const events = [makeEvent(SESSION_A, "2026-11-25T11:00:00.000Z")];

		const report = await readLiveness({ projectKey: KEY, sessions: [{ sessionId: SESSION_A, events }], now: NOW });

		expect(report.sessions[SESSION_A]).toMatchObject({ state: "working", maybeStuck: true, quietMinutes: 60 });
		expect(report.unlinked).toEqual([]);
	});

	it("reads a Stop presence linked to the session as waiting", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_A, state: "waiting", hookEvent: "Stop" });

		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A), now: NOW });

		expect(report.sessions[SESSION_A]).toMatchObject({ state: "waiting", quietMinutes: 10, maybeStuck: false });
	});

	it("lets the newest `at` of two presences linked to one session win", async () => {
		await putPresence("claude-old", { sessionId: SESSION_A, state: "working", at: "2026-11-25T11:00:00.000Z" });
		await putPresence("claude-new", {
			sessionId: SESSION_A,
			state: "waiting",
			at: "2026-11-25T11:30:00.000Z",
			hookEvent: "Stop",
		});

		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A), now: NOW });

		expect(report.sessions[SESSION_A].state).toBe("waiting");
	});

	it("reads a session whose newest status line is closed as ended, over a working presence", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_A });

		const report = await readLiveness({
			projectKey: KEY,
			sessions: [{ sessionId: SESSION_A, events: [makeClosed(SESSION_A, "other_session")] }],
			now: NOW,
		});

		expect(report.sessions[SESSION_A]).toMatchObject({ state: "ended", closedHow: "other_session" });
	});

	it("judges each asked session on its own status line", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_A });

		const report = await readLiveness({
			projectKey: KEY,
			sessions: [
				{ sessionId: SESSION_A, events: [] },
				{ sessionId: SESSION_B, events: [makeClosed(SESSION_B)] },
			],
			now: NOW,
		});

		expect(report.sessions[SESSION_A].state).toBe("working");
		expect(report.sessions[SESSION_B].state).toBe("ended");
	});

	it("reads an old ended mark on disk as nothing", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_A });
		const marks = path.join(appData, "aidemd", KEY, "ended");
		await mkdir(marks, { recursive: true });
		await writeFile(
			path.join(marks, `${SESSION_A}.json`),
			JSON.stringify({ v: 1, sessionId: SESSION_A, endedAt: "2026-11-25T11:55:00.000Z", endedBy: "user" }),
		);

		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A), now: NOW });

		expect(report.sessions[SESSION_A].state).toBe("working");
	});

	it("lists a presence-only conversation (its Claude id names no log) as unlinked", async () => {
		await putPresence("claude-open");
		await putPresence("claude-waiting", { state: "waiting", hookEvent: "Stop" });

		const report = await readLiveness({ projectKey: KEY, sessions: [], now: NOW });

		const byId = Object.fromEntries(report.unlinked.map((entry) => [entry.claudeSessionId, entry.liveness]));
		expect(Object.keys(byId).sort()).toEqual(["claude-open", "claude-waiting"]);
		expect(byId["claude-open"]).toMatchObject({ state: "working", quietMinutes: 10 });
		expect(byId["claude-waiting"]).toMatchObject({ state: "waiting" });
	});

	it("does not list a presence-only conversation whose Claude id names a live log", async () => {
		await putPresence("claude-with-log");
		await putLog("claude-with-log");

		const report = await readLiveness({ projectKey: KEY, sessions: [], now: NOW });

		expect(report.unlinked).toEqual([]);
	});

	it("does not list a presence-only conversation whose Claude id names an archived log", async () => {
		await putPresence("claude-archived");
		await putLog("claude-archived", "archived");

		const report = await readLiveness({ projectKey: KEY, sessions: [], now: NOW });

		expect(report.unlinked).toEqual([]);
	});

	it("puts a presence linked to a session that was not asked about, whose log exists, in neither list", async () => {
		await putPresence("claude-zzzz", { sessionId: SESSION_OTHER });
		await putLog(SESSION_OTHER);

		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A), now: NOW });

		expect(Object.keys(report.sessions)).toEqual([SESSION_A]);
		expect(report.unlinked).toEqual([]);
	});

	it("skips a malformed presence file without failing the report", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_A });
		await writeFile(resolvePresenceFile({ projectKey: KEY, claudeSessionId: "claude-bad" }), "{not json");

		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A), now: NOW });

		expect(report.sessions[SESSION_A].state).toBe("working");
		expect(report.unlinked).toEqual([]);
	});

	it("answers working for a session of a project with no presence folder at all", async () => {
		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A), now: NOW });

		expect(report.sessions[SESSION_A]).toMatchObject({ state: "working", lastActivityAt: null });
	});

	it("reads the earlier and the current session of one live conversation as working", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_B, earlierSessionIds: [SESSION_A] });

		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A, SESSION_B), now: NOW });

		expect(report.sessions[SESSION_A]).toMatchObject({ state: "working", quietMinutes: 10 });
		expect(report.sessions[SESSION_B]).toMatchObject({ state: "working", quietMinutes: 10 });
		expect(report.unlinked).toEqual([]);
	});

	it("judges each session of one conversation by its own newest status line", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_B, earlierSessionIds: [SESSION_A] });

		const report = await readLiveness({
			projectKey: KEY,
			sessions: [
				{ sessionId: SESSION_A, events: [makeClosed(SESSION_A)] },
				{ sessionId: SESSION_B, events: [] },
			],
			now: NOW,
		});

		expect(report.sessions[SESSION_A]).toMatchObject({ state: "ended", closedHow: "end_hook" });
		expect(report.sessions[SESSION_B].state).toBe("working");
		expect(report.unlinked).toEqual([]);
	});

	it("keeps a conversation with no log out of the asked sessions and judges it once", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_A });
		await putPresence("claude-open");

		const report = await readLiveness({ projectKey: KEY, sessions: ask(SESSION_A), now: NOW });

		expect(report.unlinked.map((entry) => entry.claudeSessionId)).toEqual(["claude-open"]);
	});

	it("judges a session with no presence from its own events beside a conversation it is not part of", async () => {
		await putPresence("claude-aaaa", { sessionId: SESSION_A });
		const events = [makeEvent(SESSION_B, "2026-11-25T11:00:00.000Z")];

		const report = await readLiveness({ projectKey: KEY, sessions: [{ sessionId: SESSION_B, events }], now: NOW });

		expect(report.sessions[SESSION_B]).toMatchObject({ state: "working", quietMinutes: 60 });
	});
});
