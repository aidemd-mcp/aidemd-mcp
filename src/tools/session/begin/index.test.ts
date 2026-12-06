import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const { mockSpawn } = vi.hoisted(() => ({ mockSpawn: vi.fn() }));

vi.mock("node:child_process", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:child_process")>();
	return { ...actual, spawn: mockSpawn };
});

import resolve from "@/util/runtimePaths/resolve/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";

type Begin = typeof import("./index.js").default;

const CALLER = "claude-me";
const OTHER = "claude-other";

let begin: Begin;
let appData: string;
let project: string;
let projectKey: string;

/** The hooks' presence of the caller's conversation, found by the server through its ancestor pid. */
async function putPresence(claudeSessionId: string, fields: Record<string, unknown> = {}): Promise<void> {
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
			...fields,
		}),
		"utf-8",
	);
}

/** A log opened by a `started` line, the way a SessionStart hook opens it. */
async function openLog(logId: string): Promise<void> {
	const line = build({ logId, pid: 1, now: Date.now() - 1000, fields: { kind: "started", by: "hook" } });
	expect(await createLog({ projectKey, logId, line })).toBe("created");
}

/** The parsed lines of one session's log; empty when it has none. */
async function readLines(logId: string): Promise<{ kind: string }[]> {
	let content: string;
	try {
		content = await readFile(resolveSessionLog({ projectKey, sessionId: logId }), "utf-8");
	} catch {
		return [];
	}
	return content
		.split("\n")
		.filter((text) => text !== "")
		.map((text) => JSON.parse(text) as { kind: string });
}

beforeEach(async () => {
	vi.resetModules();
	mockSpawn.mockClear();
	appData = await mkdtemp(path.join(tmpdir(), "aide-orch-begin-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-orch-begin-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot: project }).projectKey;

	// A session bound through its ancestor list to the presence whose claudePid matches.
	await putPresence(CALLER, { claudePid: 200 });
	const { default: bindConversation } = await import("@/service/session/records/record/session/bindConversation/index.js");
	bindConversation({ projectRoot: project, ancestorPids: Promise.resolve([100, 200]), claudeSessionId: null });
	begin = (await import("./index.js")).default;
});

afterEach(async () => {
	expect(await readdir(project)).toEqual([]);
	vi.unstubAllEnvs();
	await Promise.all([appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("begin", () => {
	it("appends one orchestration_began to the hook's log, writes no second started and answers clean", async () => {
		await openLog(CALLER);

		const reply = await begin({ root: project, input: { projectRoot: "/work/app", kanbanTag: "app" } });

		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started", "orchestration_began"]);
		expect(reply).toBe(
			`orchestration began; clean: no other session of this project is open; page: not running [observer-session ${CALLER}]`,
		);
	});

	it("creates the log with started{server} first when no hook did, then records the begin", async () => {
		const reply = await begin({ root: project, input: { kanbanTag: "app" } });

		const lines = await readLines(CALLER);
		expect(lines.map(({ kind }) => kind)).toEqual(["started", "orchestration_began"]);
		expect(lines[0]).toMatchObject({ by: "server" });
		expect(reply.startsWith("orchestration began; clean:")).toBe(true);
	});

	it("says a second call already began, records nothing more and still runs the check", async () => {
		await openLog(CALLER);
		await begin({ root: project, input: {} });
		await openLog(OTHER);

		const reply = await begin({ root: project, input: {} });

		expect((await readLines(CALLER)).filter(({ kind }) => kind === "orchestration_began")).toHaveLength(1);
		expect(reply.startsWith("orchestration already began in this session; nothing recorded; HALT:")).toBe(true);
		expect(reply).toContain(`${OTHER} (session)`);
	});

	it("halts while another log is open, with one halted line in the caller's log", async () => {
		await openLog(CALLER);
		await openLog(OTHER);

		const reply = await begin({ root: project, input: {} });

		expect(reply).toContain("HALT: this session is started and open, and another session of this project is open:");
		expect(reply).toContain("Do not call aide_orchestration_begin again");
		expect((await readLines(CALLER)).filter(({ kind }) => kind === "halted")).toHaveLength(1);
		expect(reply.endsWith(`[observer-session ${CALLER}]`)).toBe(true);
	});

	it("answers an invalid input without recording or checking", async () => {
		await openLog(CALLER);

		const reply = await begin({ root: project, input: { bogus: 1 } });

		expect(reply.startsWith("not started: invalid input (")).toBe(true);
		expect(reply).not.toContain("clean");
		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started"]);
	});

	it("starts no process", async () => {
		await openLog(CALLER);
		await openLog(OTHER);

		await begin({ root: project, input: {} });

		expect(mockSpawn).not.toHaveBeenCalled();
	});
});
