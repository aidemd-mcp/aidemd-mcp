import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import touchPresence from "@/service/session/records/touchPresence/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import linkPresence from "./index.js";

const CLAUDE = "claude-bbbb";
const FIRST = "claude-aaaa";
const SECOND = "20261125T100000000Z-abc123";

let appData: string;
let projectRoot: string;
let projectKey: string;
let presenceFile: string;

async function readStored(): Promise<Record<string, unknown>> {
	return JSON.parse(await readFile(presenceFile, "utf-8"));
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-link-presence-"));
	projectRoot = await mkdtemp(path.join(tmpdir(), "aide-link-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot }).projectKey;
	presenceFile = resolvePresenceFile({ projectKey, claudeSessionId: CLAUDE });
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
	await rm(projectRoot, { recursive: true, force: true });
});

describe("linkPresence", () => {
	it("creates a working SessionStart presence with the link when none exists", async () => {
		const before = Date.now();

		expect(await linkPresence({ projectKey, claudeSessionId: CLAUDE, logId: FIRST })).toBe(true);

		const stored = await readStored();
		expect(stored).toMatchObject({ v: 1, claudeSessionId: CLAUDE, sessionId: FIRST, state: "working", hookEvent: "SessionStart" });
		expect(Date.parse(stored.at as string)).toBeGreaterThanOrEqual(before - 1000);
	});

	it("adds the link without changing the state, the time, the hook or the process id", async () => {
		await touchPresence({
			projectRoot,
			claudeSessionId: CLAUDE,
			hookEvent: "Stop",
			state: "waiting",
			at: "2026-12-06T10:00:00.000Z",
			transcriptPath: "/t/a.jsonl",
			claudePid: 4242,
		});

		expect(await linkPresence({ projectKey, claudeSessionId: CLAUDE, logId: FIRST })).toBe(true);

		expect(await readStored()).toEqual({
			v: 1,
			claudeSessionId: CLAUDE,
			sessionId: FIRST,
			state: "waiting",
			at: "2026-12-06T10:00:00.000Z",
			hookEvent: "Stop",
			transcriptPath: "/t/a.jsonl",
			claudePid: 4242,
		});
	});

	it("moves the previous link into the earlier ones when another arrives", async () => {
		await linkPresence({ projectKey, claudeSessionId: CLAUDE, logId: FIRST });

		await linkPresence({ projectKey, claudeSessionId: CLAUDE, logId: SECOND });

		expect(await readStored()).toMatchObject({ sessionId: SECOND, earlierSessionIds: [FIRST] });
	});

	it("writes nothing when the presence already carries the link", async () => {
		await linkPresence({ projectKey, claudeSessionId: CLAUDE, logId: FIRST });
		const before = await stat(presenceFile);
		await new Promise((done) => setTimeout(done, 20));

		expect(await linkPresence({ projectKey, claudeSessionId: CLAUDE, logId: FIRST })).toBe(true);

		expect((await stat(presenceFile)).mtimeMs).toBe(before.mtimeMs);
	});

	it("returns false for a Claude id that is not a safe name", async () => {
		expect(await linkPresence({ projectKey, claudeSessionId: "../escape", logId: FIRST })).toBe(false);
	});
});
