import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, homedir: vi.fn(() => actual.homedir()) };
});

import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";

type Close = typeof import("./index.js").default;

const CALLER_LOG = "caller-log";
const CALLER_CLAUDE = "caller-claude";
const OTHER_LOG = "other-log";
const OTHER_CLAUDE = "other-claude";

let close: Close;
let home: string;
let appData: string;
let project: string;
let projectKey: string;

async function makeLog(logId: string): Promise<void> {
	const line = build({ logId, pid: 1, now: Date.now() - 1000, fields: { kind: "started", by: "hook" } });
	expect(await createLog({ projectKey, logId, line })).toBe("created");
}

async function makePresence(claudeSessionId: string, extra: Record<string, unknown> = {}): Promise<void> {
	const file = resolvePresenceFile({ projectKey, claudeSessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(
		file,
		JSON.stringify({
			v: 1,
			claudeSessionId,
			state: "working",
			at: new Date().toISOString(),
			hookEvent: "SessionStart",
			...extra,
		}),
	);
}

async function readLines(logId: string): Promise<Record<string, unknown>[]> {
	const content = await readFile(resolveSessionLog({ projectKey, sessionId: logId }), "utf-8");
	return content
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line) as Record<string, unknown>);
}

function closeIt(id: string): ReturnType<Close> {
	return close({ projectRoot: project, id, byLogId: CALLER_LOG, callerClaudeSessionId: CALLER_CLAUDE });
}

beforeEach(async () => {
	vi.resetModules();
	close = (await import("./index.js")).default;
	home = await mkdtemp(path.join(tmpdir(), "aide-close-home-"));
	appData = await mkdtemp(path.join(tmpdir(), "aide-close-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-close-project-"));
	vi.mocked((await import("node:os")).homedir).mockReturnValue(home);
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot: project }).projectKey;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await Promise.all([home, appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("close", () => {
	it("appends one closed{other_session, bySessionId} to the named log and it reads closed", async () => {
		await makeLog(OTHER_LOG);

		const outcome = await closeIt(OTHER_LOG);

		expect(outcome).toEqual({ outcome: "closed", id: OTHER_LOG });
		const lines = await readLines(OTHER_LOG);
		expect(lines).toHaveLength(2);
		expect(lines[1]).toMatchObject({ kind: "closed", how: "other_session", bySessionId: CALLER_LOG, sessionId: OTHER_LOG });
		expect(await readStatus({ projectKey, logId: OTHER_LOG })).toMatchObject({ state: "closed", closedHow: "other_session" });
	});

	it("closes a log named by a presence's Claude id through its link", async () => {
		await makeLog(OTHER_LOG);
		await makePresence(OTHER_CLAUDE, { sessionId: OTHER_LOG });

		const outcome = await closeIt(OTHER_CLAUDE);

		expect(outcome).toEqual({ outcome: "closed", id: OTHER_CLAUDE });
		expect((await readLines(OTHER_LOG)).map((line) => line.kind)).toEqual(["started", "closed"]);
	});

	it("creates the log of a presence-only conversation with one closed line", async () => {
		await makePresence(OTHER_CLAUDE);

		const outcome = await closeIt(OTHER_CLAUDE);

		expect(outcome).toEqual({ outcome: "closed", id: OTHER_CLAUDE });
		const lines = await readLines(OTHER_CLAUDE);
		expect(lines).toHaveLength(1);
		expect(lines[0]).toMatchObject({ kind: "closed", how: "other_session", bySessionId: CALLER_LOG, sessionId: OTHER_CLAUDE });
		expect((await readStatus({ projectKey, logId: OTHER_CLAUDE })).state).toBe("closed");
	});

	it("says already-closed the second time and writes nothing", async () => {
		await makeLog(OTHER_LOG);
		await closeIt(OTHER_LOG);

		const again = await closeIt(OTHER_LOG);

		expect(again).toEqual({ outcome: "already-closed", id: OTHER_LOG });
		expect(await readLines(OTHER_LOG)).toHaveLength(2);
	});

	it("says already-closed for an archived closed log and leaves it in the archive", async () => {
		await makeLog(OTHER_LOG);
		await closeIt(OTHER_LOG);
		const archived = resolveArchivedLog({ projectKey, sessionId: OTHER_LOG });
		await mkdir(path.dirname(archived), { recursive: true });
		await rename(resolveSessionLog({ projectKey, sessionId: OTHER_LOG }), archived);

		const outcome = await closeIt(OTHER_LOG);

		expect(outcome.outcome).toBe("already-closed");
		await expect(readFile(archived, "utf-8")).resolves.toContain("closed");
	});

	it("refuses the caller's own log id and Claude id", async () => {
		await makeLog(CALLER_LOG);
		await makePresence(CALLER_CLAUDE, { sessionId: CALLER_LOG });

		expect(await closeIt(CALLER_LOG)).toEqual({ outcome: "own-session", id: CALLER_LOG });
		expect(await closeIt(CALLER_CLAUDE)).toEqual({ outcome: "own-session", id: CALLER_CLAUDE });
		expect(await readLines(CALLER_LOG)).toHaveLength(1);
	});

	it("refuses another Claude id of the caller's own conversation (a /clear pair)", async () => {
		await makeLog(CALLER_LOG);
		await makePresence(CALLER_CLAUDE, { sessionId: CALLER_LOG });
		await makePresence("caller-claude-after-clear", { sessionId: CALLER_LOG });

		const outcome = await closeIt("caller-claude-after-clear");

		expect(outcome).toEqual({ outcome: "own-session", id: "caller-claude-after-clear" });
		expect(await readLines(CALLER_LOG)).toHaveLength(1);
	});

	it("is unknown when no log and no presence carries the id", async () => {
		expect(await closeIt("nobody")).toEqual({ outcome: "unknown", id: "nobody" });
	});

	it("is invalid-id for an id that is not one safe segment", async () => {
		const outcome = await closeIt("../escape");

		expect(outcome.outcome).toBe("invalid-id");
		expect(outcome.detail).toBeTruthy();
	});

	it("is failed with the reason, never a throw, for a relative projectRoot", async () => {
		const outcome = await close({
			projectRoot: "relative/path",
			id: OTHER_LOG,
			byLogId: CALLER_LOG,
			callerClaudeSessionId: null,
		});

		expect(outcome.outcome).toBe("failed");
		expect(outcome.detail).toBeTruthy();
	});
});
