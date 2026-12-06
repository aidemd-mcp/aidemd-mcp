import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import openConversation from "@/service/session/records/openConversation/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import endConversation from "./index.js";

const CLAUDE = "claude-aaaa";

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
	appData = await mkdtemp(path.join(tmpdir(), "aide-end-conversation-"));
	projectRoot = await mkdtemp(path.join(tmpdir(), "aide-end-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot }).projectKey;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
	await rm(projectRoot, { recursive: true, force: true });
});

describe("endConversation", () => {
	it("appends one closed line by end_hook and reads closed", async () => {
		await openConversation({ projectKey, claudeSessionId: CLAUDE });

		const result = await endConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ outcome: "closed" });
		const lines = await readLines(CLAUDE);
		expect(lines.map((line) => line.kind)).toEqual(["started", "closed"]);
		expect(lines[1]).toMatchObject({ how: "end_hook" });
		expect(await readStatus({ projectKey, logId: CLAUDE })).toMatchObject({ state: "closed", closedHow: "end_hook" });
	});

	it("gives one closed line when it runs twice", async () => {
		await openConversation({ projectKey, claudeSessionId: CLAUDE });
		await endConversation({ projectKey, claudeSessionId: CLAUDE });

		const second = await endConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(second).toEqual({ outcome: "already-closed" });
		expect((await readLines(CLAUDE)).filter((line) => line.kind === "closed")).toHaveLength(1);
	});

	it("writes nothing when the conversation has no log", async () => {
		const result = await endConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ outcome: "no-log" });
		await expect(readFile(resolveSessionLog({ projectKey, sessionId: CLAUDE }), "utf-8")).rejects.toThrow();
		expect((await readStatus({ projectKey, logId: CLAUDE })).state).toBe("missing");
	});

	it("leaves an archived log alone and reports it already closed", async () => {
		await openConversation({ projectKey, claudeSessionId: CLAUDE });
		const archived = resolveArchivedLog({ projectKey, sessionId: CLAUDE });
		await mkdir(path.dirname(archived), { recursive: true });
		await rename(resolveSessionLog({ projectKey, sessionId: CLAUDE }), archived);

		const result = await endConversation({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ outcome: "already-closed" });
		await expect(readFile(resolveSessionLog({ projectKey, sessionId: CLAUDE }), "utf-8")).rejects.toThrow();
	});

	it("fails as a value for a Claude id that is not a safe name", async () => {
		expect(await endConversation({ projectKey, claudeSessionId: "../escape" })).toEqual({ outcome: "no-log" });
	});
});
