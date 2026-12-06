import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import endConversation from "@/service/session/records/endConversation/index.js";
import openConversation from "@/service/session/records/openConversation/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import touchPresence from "@/service/session/records/touchPresence/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import joinClear from "./index.js";

let appData: string;
let projectRoot: string;
let projectKey: string;

/** Writes one hook call's presence for a Claude id, as the SessionStart hook's own touch does. */
async function touch(claudeSessionId: string, claudePid: number | undefined, at: string): Promise<void> {
	await touchPresence({
		projectRoot,
		claudeSessionId,
		hookEvent: "SessionStart",
		state: "working",
		at,
		...(claudePid !== undefined ? { claudePid } : {}),
	});
}

/** A conversation as the hook leaves it: presence with the process id, and its log opened. */
async function startConversation(claudeSessionId: string, claudePid: number, at: string): Promise<void> {
	await touch(claudeSessionId, claudePid, at);
	await openConversation({ projectKey, claudeSessionId });
}

async function readKinds(logId: string): Promise<string[]> {
	const text = await readFile(resolveSessionLog({ projectKey, sessionId: logId }), "utf-8");
	return text
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line).kind);
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-join-clear-"));
	projectRoot = await mkdtemp(path.join(tmpdir(), "aide-join-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot }).projectKey;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
	await rm(projectRoot, { recursive: true, force: true });
});

describe("joinClear", () => {
	it("links the new id to the log of the conversation with the same process id and appends one cleared", async () => {
		await startConversation("claude-a", 111, "2026-12-06T10:00:00.000Z");
		await touch("claude-b", 111, "2026-12-06T10:05:00.000Z");

		const result = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 111 });

		expect(result).toEqual({ outcome: "joined", logId: "claude-a" });
		expect(await resolveLogId({ projectKey, claudeSessionId: "claude-b" })).toBe("claude-a");
		expect(await readKinds("claude-a")).toEqual(["started", "cleared"]);
		const lines = (await readFile(resolveSessionLog({ projectKey, sessionId: "claude-a" }), "utf-8")).trim().split("\n");
		expect(JSON.parse(lines[1])).toMatchObject({ fromClaudeSessionId: "claude-a", toClaudeSessionId: "claude-b" });
		await expect(readFile(resolveSessionLog({ projectKey, sessionId: "claude-b" }), "utf-8")).rejects.toThrow();
		expect((await readStatus({ projectKey, logId: "claude-a" })).state).toBe("open");
	});

	it("joins whether or not the old id's SessionEnd ran", async () => {
		await startConversation("claude-a", 111, "2026-12-06T10:00:00.000Z");
		await touchPresence({
			projectRoot,
			claudeSessionId: "claude-a",
			hookEvent: "SessionEnd",
			state: "ended",
			at: "2026-12-06T10:04:00.000Z",
			claudePid: 111,
		});
		await touch("claude-b", 111, "2026-12-06T10:05:00.000Z");

		const result = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 111 });

		expect(result).toEqual({ outcome: "joined", logId: "claude-a" });
		expect(await readKinds("claude-a")).toEqual(["started", "cleared"]);
	});

	it("writes nothing on a repeat join", async () => {
		await startConversation("claude-a", 111, "2026-12-06T10:00:00.000Z");
		await touch("claude-b", 111, "2026-12-06T10:05:00.000Z");
		await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 111 });

		const repeat = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 111 });

		expect(repeat).toEqual({ outcome: "already-joined", logId: "claude-a" });
		expect(await readKinds("claude-a")).toEqual(["started", "cleared"]);
	});

	it("never crosses two Claude processes clearing in one project", async () => {
		await startConversation("claude-a1", 111, "2026-12-06T10:00:00.000Z");
		await startConversation("claude-a2", 222, "2026-12-06T10:00:01.000Z");
		await touch("claude-b1", 111, "2026-12-06T10:05:00.000Z");
		await touch("claude-b2", 222, "2026-12-06T10:05:00.000Z");

		const second = await joinClear({ projectKey, claudeSessionId: "claude-b2", claudePid: 222 });
		const first = await joinClear({ projectKey, claudeSessionId: "claude-b1", claudePid: 111 });

		expect(first).toEqual({ outcome: "joined", logId: "claude-a1" });
		expect(second).toEqual({ outcome: "joined", logId: "claude-a2" });
		expect(await readKinds("claude-a1")).toEqual(["started", "cleared"]);
		expect(await readKinds("claude-a2")).toEqual(["started", "cleared"]);
	});

	it("lets the newer presence win over a stale one of a dead process with the same pid", async () => {
		await startConversation("claude-old", 111, "2026-12-05T09:00:00.000Z");
		await startConversation("claude-new", 111, "2026-12-06T10:00:00.000Z");
		await touch("claude-b", 111, "2026-12-06T10:05:00.000Z");

		const result = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 111 });

		expect(result).toEqual({ outcome: "joined", logId: "claude-new" });
		expect(await readKinds("claude-old")).toEqual(["started"]);
	});

	it("reports no-source without a process id", async () => {
		await startConversation("claude-a", 111, "2026-12-06T10:00:00.000Z");
		await touch("claude-b", undefined, "2026-12-06T10:05:00.000Z");

		const result = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: null });

		expect(result).toEqual({ outcome: "no-source" });
		expect(await readKinds("claude-a")).toEqual(["started"]);
	});

	it("reports no-source when no other presence has the process id", async () => {
		await startConversation("claude-a", 111, "2026-12-06T10:00:00.000Z");
		await touch("claude-b", 999, "2026-12-06T10:05:00.000Z");

		const result = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 999 });

		expect(result).toEqual({ outcome: "no-source" });
		expect(await resolveLogId({ projectKey, claudeSessionId: "claude-b" })).toBe("claude-b");
	});

	it("reports no-source and links nothing when the source conversation has no log", async () => {
		await touch("claude-a", 111, "2026-12-06T10:00:00.000Z");
		await touch("claude-b", 111, "2026-12-06T10:05:00.000Z");

		const result = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 111 });

		expect(result).toEqual({ outcome: "no-source" });
		expect(await resolveLogId({ projectKey, claudeSessionId: "claude-b" })).toBe("claude-b");
	});

	it("restores an archived source log before appending cleared", async () => {
		await startConversation("claude-a", 111, "2026-12-06T10:00:00.000Z");
		await endConversation({ projectKey, claudeSessionId: "claude-a" });
		const archived = resolveArchivedLog({ projectKey, sessionId: "claude-a" });
		await mkdir(path.dirname(archived), { recursive: true });
		await rename(resolveSessionLog({ projectKey, sessionId: "claude-a" }), archived);
		await touch("claude-b", 111, "2026-12-06T10:05:00.000Z");

		const result = await joinClear({ projectKey, claudeSessionId: "claude-b", claudePid: 111 });

		expect(result).toEqual({ outcome: "joined", logId: "claude-a" });
		expect(await readKinds("claude-a")).toEqual(["started", "closed", "cleared"]);
	});
});
