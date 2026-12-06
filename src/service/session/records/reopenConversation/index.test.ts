import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import endConversation from "@/service/session/records/endConversation/index.js";
import openConversation from "@/service/session/records/openConversation/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import reopenConversation from "./index.js";

const LOG = "claude-aaaa";

let appData: string;
let projectRoot: string;
let projectKey: string;

async function readKinds(): Promise<unknown[]> {
	const text = await readFile(resolveSessionLog({ projectKey, sessionId: LOG }), "utf-8");
	return text
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line).kind);
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-reopen-conversation-"));
	projectRoot = await mkdtemp(path.join(tmpdir(), "aide-reopen-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot }).projectKey;
	await openConversation({ projectKey, claudeSessionId: LOG });
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
	await rm(projectRoot, { recursive: true, force: true });
});

describe("reopenConversation", () => {
	it.each(["prompt", "tool_call", "report"] as const)("appends reopened by %s to a closed log", async (by) => {
		await endConversation({ projectKey, claudeSessionId: LOG });

		const result = await reopenConversation({ projectKey, logId: LOG, by });

		expect(result).toEqual({ outcome: "reopened" });
		expect(await readKinds()).toEqual(["started", "closed", "reopened"]);
		const text = await readFile(resolveSessionLog({ projectKey, sessionId: LOG }), "utf-8");
		expect(JSON.parse(text.trim().split("\n")[2])).toMatchObject({ by });
		expect((await readStatus({ projectKey, logId: LOG })).state).toBe("open");
	});

	it("stamps the line with the caller's nextSeq when it passes one, and with a hook-band seq otherwise", async () => {
		await endConversation({ projectKey, claudeSessionId: LOG });

		await reopenConversation({ projectKey, logId: LOG, by: "report", nextSeq: () => 42 });

		const text = await readFile(resolveSessionLog({ projectKey, sessionId: LOG }), "utf-8");
		expect(JSON.parse(text.trim().split("\n")[2])).toMatchObject({ kind: "reopened", seq: 42 });
		await endConversation({ projectKey, claudeSessionId: LOG });
		await reopenConversation({ projectKey, logId: LOG, by: "prompt" });
		const lines = (await readFile(resolveSessionLog({ projectKey, sessionId: LOG }), "utf-8")).trim().split("\n");
		expect(JSON.parse(lines[4]).seq).toBeGreaterThan(1_000_000_000_000);
	});

	it("writes nothing to a log that is already open", async () => {
		const result = await reopenConversation({ projectKey, logId: LOG, by: "prompt" });

		expect(result).toEqual({ outcome: "open" });
		expect(await readKinds()).toEqual(["started"]);
	});

	it("reports no-log for a log that does not exist", async () => {
		expect(await reopenConversation({ projectKey, logId: "no-such-log", by: "report" })).toEqual({ outcome: "no-log" });
	});

	it("restores an archived closed log before reopening it", async () => {
		await endConversation({ projectKey, claudeSessionId: LOG });
		const archived = resolveArchivedLog({ projectKey, sessionId: LOG });
		await mkdir(path.dirname(archived), { recursive: true });
		await rename(resolveSessionLog({ projectKey, sessionId: LOG }), archived);

		const result = await reopenConversation({ projectKey, logId: LOG, by: "report" });

		expect(result).toEqual({ outcome: "reopened" });
		expect(await readKinds()).toEqual(["started", "closed", "reopened"]);
	});
});
