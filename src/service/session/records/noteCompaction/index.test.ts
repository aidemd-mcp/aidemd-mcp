import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import openConversation from "@/service/session/records/openConversation/index.js";
import readIndex from "@/service/session/records/shared/statusIndex/readIndex/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import noteCompaction from "./index.js";

const CLAUDE = "claude-aaaa";

let appData: string;
let projectRoot: string;
let projectKey: string;

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-note-compaction-"));
	projectRoot = await mkdtemp(path.join(tmpdir(), "aide-compact-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot }).projectKey;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
	await rm(projectRoot, { recursive: true, force: true });
});

describe("noteCompaction", () => {
	it("appends one compacted line, leaves the status open and the index entry as it was", async () => {
		await openConversation({ projectKey, claudeSessionId: CLAUDE });
		const entryBefore = (await readIndex({ projectKey }))?.logs[CLAUDE];

		const result = await noteCompaction({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ outcome: "noted" });
		const lines = (await readFile(resolveSessionLog({ projectKey, sessionId: CLAUDE }), "utf-8")).trim().split("\n");
		expect(lines.map((line) => JSON.parse(line).kind)).toEqual(["started", "compacted"]);
		expect((await readIndex({ projectKey }))?.logs[CLAUDE]).toEqual(entryBefore);
		expect((await readStatus({ projectKey, logId: CLAUDE })).state).toBe("open");
	});

	it("reports no-log and writes nothing when the conversation has no log", async () => {
		const result = await noteCompaction({ projectKey, claudeSessionId: CLAUDE });

		expect(result).toEqual({ outcome: "no-log" });
		expect((await readStatus({ projectKey, logId: CLAUDE })).state).toBe("missing");
	});
});
