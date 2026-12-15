import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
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
import parseSessionTag from "@/service/session/records/shared/parseSessionTag/index.js";

type Event = typeof import("./index.js").default;

const CALLER = "claude-me";
const OTHER = "claude-other";
const REPORT = { kind: "release", version: "1.2.3" };

let event: Event;
let appData: string;
let project: string;
let projectKey: string;

/** Binds the process session to the caller's presence through an ancestor list, with freshly loaded modules. */
async function bindCaller(): Promise<void> {
	const { default: bindConversation } = await import("@/service/session/records/record/session/bindConversation/index.js");
	bindConversation({ projectRoot: project, ancestorPids: Promise.resolve([100, 200]), claudeSessionId: null });
	event = (await import("./index.js")).default;
}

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

/** Closes a log the way a SessionEnd hook does: one `closed` line after its `started`. */
async function closeLog(logId: string): Promise<void> {
	const line = build({ logId, pid: 1, now: Date.now() - 500, fields: { kind: "closed", how: "end_hook" } });
	await appendFile(resolveSessionLog({ projectKey, sessionId: logId }), `${JSON.stringify(line)}\n`, "utf-8");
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
	appData = await mkdtemp(path.join(tmpdir(), "aide-event-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-event-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot: project }).projectKey;
	await putPresence(CALLER, { claudePid: 200 });
	await bindCaller();
});

afterEach(async () => {
	expect(await readdir(project)).toEqual([]);
	vi.doUnmock("@/service/session/records/record/store/index.js");
	vi.unstubAllEnvs();
	await Promise.all([appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("event", () => {
	it("records a report in an open session and answers clean", async () => {
		await openLog(CALLER);

		const reply = await event({ root: project, input: REPORT });

		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started", "release"]);
		expect(reply).toBe(
			`recorded; page did not receive it; clean: no other session of this project is open; page: not running [observer-session ${CALLER}]`,
		);
	});

	it("records a report in a closed session, says it reopened it, and the log reads open", async () => {
		await openLog(CALLER);
		await closeLog(CALLER);

		const reply = await event({ root: project, input: REPORT });

		expect(reply.startsWith("recorded; reopened this closed session; page did not receive it; clean:")).toBe(true);
		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started", "closed", "reopened", "release"]);
	});

	it("refuses an orchestration_began report with the start-refused text and records nothing", async () => {
		await openLog(CALLER);

		const reply = await event({ root: project, input: { kind: "orchestration_began" } });

		expect(
			reply.startsWith("refused: aide_orchestration_begin records that this session ran /aide; nothing recorded; clean:"),
		).toBe(true);
		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started"]);
	});

	it("answers a session_started report as an invalid event, like any unknown kind", async () => {
		await openLog(CALLER);

		const reply = await event({ root: project, input: { kind: "session_started" } });

		expect(reply.startsWith("not recorded: invalid event (")).toBe(true);
		expect(reply).not.toContain("page received it");
		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started"]);
	});

	it("keeps the refusal of a reported move and records nothing", async () => {
		await openLog(CALLER);

		const reply = await event({ root: project, input: { kind: "folder_moved", from: "src/a", to: "src/b" } });

		expect(
			reply.startsWith("refused: a move is recorded by aide_move itself, never reported; nothing recorded; clean:"),
		).toBe(true);
		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started"]);
	});

	it("refuses a reported folder allow and records nothing", async () => {
		await openLog(CALLER);
		const outside = path.resolve(tmpdir(), "aide-allow-outside");

		const reply = await event({
			root: project,
			input: { kind: "folder_allowed", path: outside, label: "suite", reason: "system-root" },
		});

		expect(
			reply.startsWith(
				"refused: a folder allow is recorded by aide_allow_path_read itself, never reported; nothing recorded; clean:",
			),
		).toBe(true);
		expect(reply).not.toContain("page received it");
		expect(reply).not.toContain("page did not receive it");
		expect((await readLines(CALLER)).map(({ kind }) => kind)).toEqual(["started"]);
	});

	it("ends every reply with a tag the hook reads back", async () => {
		await openLog(CALLER);

		const reply = await event({ root: project, input: REPORT });

		expect(reply.endsWith(`[observer-session ${CALLER}]`)).toBe(true);
		expect(parseSessionTag(reply)).toBe(CALLER);
	});

	it("halts while another session is open, then answers clean after it closes with halt_cleared written once", async () => {
		await openLog(CALLER);
		await openLog(OTHER);

		const halted = await event({ root: project, input: REPORT });

		expect(halted).toContain("HALT: this session is started and open, and another session of this project is open:");
		expect(halted).toContain(`${OTHER} (session)`);
		expect((await readLines(CALLER)).filter(({ kind }) => kind === "halted")).toHaveLength(1);

		await closeLog(OTHER);
		const cleared = await event({ root: project, input: REPORT });
		const again = await event({ root: project, input: REPORT });

		expect(cleared).toContain("clean: no other session of this project is open");
		expect(again).toContain("clean: no other session of this project is open");
		expect((await readLines(CALLER)).filter(({ kind }) => kind === "halt_cleared")).toHaveLength(1);
	});

	it("still answers with the verdict when the append fails", async () => {
		await openLog(CALLER);
		await openLog(OTHER);
		vi.resetModules();
		vi.doMock("@/service/session/records/record/store/index.js", () => ({
			default: vi.fn().mockResolvedValue({ written: false, delivered: false, detail: "disk full" }),
		}));
		await bindCaller();

		const reply = await event({ root: project, input: REPORT });

		expect(reply.startsWith("not recorded (disk full); page did not receive it; HALT:")).toBe(true);
	});

	it("starts no process", async () => {
		await openLog(CALLER);
		await openLog(OTHER);

		await event({ root: project, input: REPORT });

		expect(mockSpawn).not.toHaveBeenCalled();
	});
});
