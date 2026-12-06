import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import touchPresence from "@/service/session/records/touchPresence/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import openConversation from "./index.js";

const CLAUDE = "claude-aaaa";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;
let projectRoot: string;
let projectKey: string;

async function readLines(logId: string): Promise<Record<string, unknown>[]> {
	const text = await readFile(resolveSessionLog({ projectKey, sessionId: logId }), "utf-8");
	return text
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line));
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-open-conversation-"));
	projectRoot = await mkdtemp(path.join(tmpdir(), "aide-open-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot }).projectKey;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
	await rm(projectRoot, { recursive: true, force: true });
});

describe("openConversation", () => {
	it("creates one log named by the Claude id holding one started line from the hook", async () => {
		const result = await openConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ logId: CLAUDE, outcome: "created" });
		const lines = await readLines(CLAUDE);
		expect(lines).toHaveLength(1);
		expect(lines[0]).toMatchObject({ v: 2, kind: "started", by: "hook", claudeSessionId: CLAUDE, sessionId: CLAUDE });
		expect((await readStatus({ projectKey, logId: CLAUDE })).state).toBe("open");
	});

	it("writes nothing on a second open", async () => {
		await openConversation({ projectKey, claudeSessionId: CLAUDE });

		const result = await openConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ logId: CLAUDE, outcome: "continued" });
		expect(await readLines(CLAUDE)).toHaveLength(1);
	});

	it("appends reopened by session_start when a resume finds the log closed", async () => {
		await openConversation({ projectKey, claudeSessionId: CLAUDE });
		await appendStatus({
			projectKey,
			logId: CLAUDE,
			line: build({ logId: CLAUDE, pid: 1, now: NOW, fields: { kind: "closed", how: "end_hook" } }),
		});

		const result = await openConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ logId: CLAUDE, outcome: "reopened" });
		const lines = await readLines(CLAUDE);
		expect(lines.map((line) => line.kind)).toEqual(["started", "closed", "reopened"]);
		expect(lines[2]).toMatchObject({ by: "session_start" });
		expect((await readStatus({ projectKey, logId: CLAUDE })).state).toBe("open");
	});

	it("restores an archived log, then reopens it", async () => {
		await openConversation({ projectKey, claudeSessionId: CLAUDE });
		await appendStatus({
			projectKey,
			logId: CLAUDE,
			line: build({ logId: CLAUDE, pid: 1, now: NOW, fields: { kind: "closed", how: "end_hook" } }),
		});
		const archived = resolveArchivedLog({ projectKey, sessionId: CLAUDE });
		await mkdir(path.dirname(archived), { recursive: true });
		await rename(resolveSessionLog({ projectKey, sessionId: CLAUDE }), archived);

		const result = await openConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result.outcome).toBe("reopened");
		expect((await readLines(CLAUDE)).map((line) => line.kind)).toEqual(["started", "closed", "reopened"]);
	});

	it("continues a log another writer created first, writing no second started", async () => {
		await createLog({
			projectKey,
			logId: CLAUDE,
			line: build({ logId: CLAUDE, pid: 1, now: NOW, fields: { kind: "started", by: "server" } }),
		});

		const result = await openConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result.outcome).toBe("continued");
		expect(await readLines(CLAUDE)).toHaveLength(1);
	});

	it("opens the log the presence links to, not one named by the Claude id", async () => {
		const legacy = "20261125T100000000Z-abc123";
		await touchPresence({
			projectRoot,
			claudeSessionId: CLAUDE,
			hookEvent: "SessionStart",
			state: "working",
			at: "2026-12-06T10:00:00.000Z",
			linkSessionId: legacy,
		});

		const result = await openConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ logId: legacy, outcome: "created" });
		expect(await readLines(legacy)).toHaveLength(1);
	});

	it("fails as a value for a Claude id that is not a safe name", async () => {
		const result = await openConversation({ projectKey, claudeSessionId: "../escape" });

		expect(result.outcome).toBe("failed");
	});
});
