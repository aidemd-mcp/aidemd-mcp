import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import type { StatusFields } from "@/service/session/records/shared/statusLine/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import readLog from "@/service/session/records/readLog/index.js";
import listConversations from "./index.js";

// Wraps the real reader so a test can see which logs a listing reads and parses.
vi.mock("@/service/session/records/readLog/index.js", async (importOriginal) => {
	const actual = await importOriginal<{ default: (...args: unknown[]) => unknown }>();
	return { default: vi.fn(actual.default) };
});

const KEY = "alpha-3f9a2c";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;

function line(logId: string, offset: number, fields: StatusFields): string {
	return JSON.stringify(build({ logId, pid: 1, now: NOW - 600_000 + offset * 1000, fields }));
}

function report(logId: string): string {
	return JSON.stringify({ v: 2, ts: new Date(NOW - 60_000).toISOString(), sessionId: logId, seq: 1, pid: 1, kind: "prompt", text: "hi" });
}

async function putLog(logId: string, lines: string[]): Promise<void> {
	const file = resolveSessionLog({ projectKey: KEY, sessionId: logId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, lines.map((entry) => `${entry}\n`).join(""), "utf-8");
}

async function putPresence(claudeSessionId: string, overrides: Record<string, unknown> = {}): Promise<void> {
	const file = resolvePresenceFile({ projectKey: KEY, claudeSessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(
		file,
		JSON.stringify({
			v: 1,
			claudeSessionId,
			state: "working",
			at: new Date(NOW - 30_000).toISOString(),
			hookEvent: "PostToolUse",
			...overrides,
		}),
	);
}

beforeEach(async () => {
	vi.mocked(readLog).mockClear();
	appData = await mkdtemp(path.join(tmpdir(), "aide-list-conversations-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("listConversations", () => {
	it("answers an empty list for a project with no records", async () => {
		expect(await listConversations({ projectKey: KEY, now: NOW })).toEqual({ data: [] });
	});

	it("answers RECORDS_UNREADABLE with the error code and the folder's role when the events folder cannot be listed", async () => {
		const events = path.dirname(resolveSessionLog({ projectKey: KEY, sessionId: "probe" }));
		await mkdir(path.dirname(events), { recursive: true });
		await writeFile(events, "not a folder");

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data).toBeUndefined();
		expect(result.error?.code).toBe("RECORDS_UNREADABLE");
		expect(result.error?.message).toMatch(/events folder/);
		expect(result.error?.message).toMatch(/\(E[A-Z]+\)/);
	});

	it("reads a conversation whose newest status line is closed as closed, with how and no liveness", async () => {
		await putLog("conv-a", [line("conv-a", 0, { kind: "started", by: "hook" }), line("conv-a", 1, { kind: "closed", how: "end_hook" })]);
		await putPresence("conv-a", { state: "ended" });

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data).toEqual([
			{ logIds: ["conv-a"], currentLogId: "conv-a", claudeSessionIds: ["conv-a"], state: "closed", closedHow: "end_hook", liveness: null },
		]);
	});

	it("reads a closed then reopened conversation as open, with a liveness", async () => {
		await putLog("conv-a", [
			line("conv-a", 0, { kind: "started", by: "hook" }),
			line("conv-a", 1, { kind: "closed", how: "end_hook" }),
			line("conv-a", 2, { kind: "reopened", by: "prompt" }),
			report("conv-a"),
		]);
		await putPresence("conv-a");

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data).toHaveLength(1);
		expect(result.data?.[0]).toMatchObject({ state: "open", currentLogId: "conv-a" });
		expect(result.data?.[0].liveness?.state).toBe("working");
	});

	it("reads a legacy log with no status line, and no presence, as an open conversation of one log", async () => {
		await putLog("20261125T090000000Z-aaaaaa", [report("20261125T090000000Z-aaaaaa")]);

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data).toMatchObject([
			{ logIds: ["20261125T090000000Z-aaaaaa"], currentLogId: "20261125T090000000Z-aaaaaa", claudeSessionIds: [], state: "open" },
		]);
		expect(result.data?.[0].liveness).not.toBeNull();
	});

	it("reads a presence-only Claude id as one open conversation judged with no events", async () => {
		await putPresence("claude-only", { state: "waiting" });

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data).toMatchObject([
			{ logIds: ["claude-only"], currentLogId: "claude-only", claudeSessionIds: ["claude-only"], state: "open" },
		]);
		expect(result.data?.[0].liveness?.state).toBe("waiting");
	});

	it("reads a /clear-joined pair, two Claude ids and one log, as one conversation whose current log is the newest presence's", async () => {
		await putLog("claude-1", [line("claude-1", 0, { kind: "started", by: "hook", claudeSessionId: "claude-1" }), report("claude-1")]);
		await putPresence("claude-1", { at: new Date(NOW - 120_000).toISOString() });
		await putPresence("claude-2", { sessionId: "claude-1" });

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data).toMatchObject([
			{ logIds: ["claude-1"], currentLogId: "claude-1", claudeSessionIds: ["claude-1", "claude-2"], state: "open" },
		]);
	});

	it("takes the state of the newest log of a resumed conversation, not of an earlier one", async () => {
		await putLog("old-log", [line("old-log", 0, { kind: "started", by: "hook" }), line("old-log", 1, { kind: "closed", how: "end_hook" })]);
		await putLog("claude-1", [line("claude-1", 0, { kind: "started", by: "hook" })]);
		await putPresence("claude-1", { sessionId: "claude-1", earlierSessionIds: ["old-log"] });

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data).toMatchObject([{ logIds: ["claude-1", "old-log"], currentLogId: "claude-1", state: "open" }]);
	});

	it("lists two unrelated conversations, one closed and one open, each by its own state", async () => {
		await putLog("conv-a", [
			line("conv-a", 0, { kind: "started", by: "hook" }),
			line("conv-a", 1, { kind: "closed", how: "other_session", bySessionId: "conv-b" }),
		]);
		await putPresence("conv-a");
		await putLog("conv-b", [line("conv-b", 0, { kind: "started", by: "hook" })]);
		await putPresence("conv-b");

		const result = await listConversations({ projectKey: KEY, now: NOW });

		expect(result.data?.map(({ currentLogId, state, closedHow }) => ({ currentLogId, state, closedHow }))).toEqual([
			{ currentLogId: "conv-a", state: "closed", closedHow: "other_session" },
			{ currentLogId: "conv-b", state: "open", closedHow: undefined },
		]);
	});

	it("lists the caller's own open conversation with no liveness, matched by log id or Claude id, and still judges the others", async () => {
		await putLog("conv-a", [line("conv-a", 0, { kind: "started", by: "hook" }), report("conv-a")]);
		await putPresence("conv-a");
		await putLog("conv-b", [line("conv-b", 0, { kind: "started", by: "hook" }), report("conv-b")]);
		await putPresence("conv-b");

		const byLog = await listConversations({ projectKey: KEY, now: NOW, caller: { logId: "conv-a", claudeSessionId: null } });
		const byClaude = await listConversations({ projectKey: KEY, now: NOW, caller: { logId: "unrelated", claudeSessionId: "conv-a" } });

		for (const result of [byLog, byClaude]) {
			expect(result.data?.map(({ currentLogId, state, liveness }) => ({ currentLogId, state, judged: liveness !== null }))).toEqual([
				{ currentLogId: "conv-a", state: "open", judged: false },
				{ currentLogId: "conv-b", state: "open", judged: true },
			]);
		}
	});

	it("never reads or parses the caller's own log, however long it is, and reads each other open log once", async () => {
		await putLog("conv-a", [line("conv-a", 0, { kind: "started", by: "hook" }), ...Array.from({ length: 2000 }, () => report("conv-a"))]);
		await putPresence("conv-a");
		await putLog("conv-b", [line("conv-b", 0, { kind: "started", by: "hook" }), report("conv-b")]);
		await putPresence("conv-b");

		await listConversations({ projectKey: KEY, now: NOW, caller: { logId: "conv-a", claudeSessionId: null } });

		const readIds = vi.mocked(readLog).mock.calls.map(([args]) => (args as { logId: string }).logId);
		expect(readIds).toEqual(["conv-b"]);
	});

	it("reads no log at all when the caller owns the only open conversation", async () => {
		await putLog("conv-a", [line("conv-a", 0, { kind: "started", by: "hook" }), report("conv-a")]);
		await putPresence("conv-a");

		await listConversations({ projectKey: KEY, now: NOW, caller: { logId: "conv-a", claudeSessionId: "conv-a" } });

		expect(readLog).not.toHaveBeenCalled();
	});
});
