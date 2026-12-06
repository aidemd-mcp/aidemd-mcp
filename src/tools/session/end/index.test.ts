import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";

type EndSession = typeof import("./index.js").default;
type Input = typeof import("./index.js").EndSessionInput;

const CALLER = "claude-me";
const OTHER_LOG = "20261125T090000000Z-bbbbbb";
const OTHER_CLAUDE = "claude-other";
const GONE_CLAUDE = "claude-gone";

let endSession: EndSession;
let EndSessionInput: Input;
let appData: string;
let project: string;
let projectKey: string;

async function putPresence(claudeSessionId: string, fields: Record<string, unknown> = {}): Promise<string> {
	const file = resolvePresenceFile({ projectKey, claudeSessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(
		file,
		JSON.stringify({
			v: 1,
			claudeSessionId,
			state: "waiting",
			at: new Date().toISOString(),
			hookEvent: "Stop",
			...fields,
		}),
		"utf-8",
	);
	return file;
}

async function openLog(logId: string): Promise<void> {
	const line = build({ logId, pid: 1, now: Date.now() - 1000, fields: { kind: "started", by: "hook" } });
	expect(await createLog({ projectKey, logId, line })).toBe("created");
}

async function readLines(logId: string): Promise<Record<string, unknown>[]> {
	const content = await readFile(resolveSessionLog({ projectKey, sessionId: logId }), "utf-8");
	return content
		.split("\n")
		.filter((text) => text !== "")
		.map((text) => JSON.parse(text) as Record<string, unknown>);
}

beforeEach(async () => {
	vi.resetModules();
	appData = await mkdtemp(path.join(tmpdir(), "aide-end-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-end-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot: project }).projectKey;

	// The caller's conversation, found through its ancestor pid like the real server does.
	await putPresence(CALLER, { claudePid: 200, state: "working" });
	const { default: bindConversation } = await import("@/service/session/records/record/session/bindConversation/index.js");
	bindConversation({ projectRoot: project, ancestorPids: Promise.resolve([100, 200]), claudeSessionId: null });
	const module = await import("./index.js");
	endSession = module.default;
	EndSessionInput = module.EndSessionInput;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await Promise.all([appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("EndSessionInput", () => {
	it("accepts one non-empty sessionId and rejects extras and empties", () => {
		expect(EndSessionInput.safeParse({ sessionId: "x" }).success).toBe(true);
		expect(EndSessionInput.safeParse({ sessionId: "" }).success).toBe(false);
		expect(EndSessionInput.safeParse({ sessionId: "x", extra: 1 }).success).toBe(false);
		expect(EndSessionInput.safeParse({}).success).toBe(false);
	});
});

describe("endSession tool", () => {
	it("answers invalid id for a malformed input and for an unsafe id", async () => {
		expect(await endSession({ root: project, input: { nope: true } })).toMatch(/^invalid id: /);
		expect(await endSession({ root: project, input: "x" })).toMatch(/^invalid id: /);
		expect(await endSession({ root: project, input: { sessionId: "../escape" } })).toMatch(/^invalid id: /);
	});

	it("closes another open session with closed { other_session, bySessionId: caller } and deletes nothing", async () => {
		await openLog(OTHER_LOG);
		const presence = await putPresence(OTHER_CLAUDE, { sessionId: OTHER_LOG });

		expect(await endSession({ root: project, input: { sessionId: OTHER_LOG } })).toBe(`closed ${OTHER_LOG}`);

		const lines = await readLines(OTHER_LOG);
		expect(lines.map((line) => line.kind)).toEqual(["started", "closed"]);
		expect(lines[1]).toMatchObject({ kind: "closed", how: "other_session", bySessionId: CALLER });
		expect(await readFile(presence, "utf-8")).toContain(OTHER_CLAUDE);
	});

	it("refuses the caller's own log id and writes nothing", async () => {
		await openLog(CALLER);

		expect(await endSession({ root: project, input: { sessionId: CALLER } })).toBe(
			`refused: ${CALLER} is this session's own conversation; it closes through its own window`,
		);
		expect((await readLines(CALLER)).map((line) => line.kind)).toEqual(["started"]);
	});

	it("refuses a log id that belongs to the caller's own conversation", async () => {
		await openLog(OTHER_LOG);
		await putPresence(CALLER, { claudePid: 200, state: "working", sessionId: OTHER_LOG });

		expect(await endSession({ root: project, input: { sessionId: OTHER_LOG } })).toBe(
			`refused: ${OTHER_LOG} is this session's own conversation; it closes through its own window`,
		);
		expect((await readLines(OTHER_LOG)).map((line) => line.kind)).toEqual(["started"]);
	});

	it("gives a presence-only Claude id a log holding one closed line", async () => {
		await putPresence(GONE_CLAUDE);

		expect(await endSession({ root: project, input: { sessionId: GONE_CLAUDE } })).toBe(`closed ${GONE_CLAUDE}`);

		const lines = await readLines(GONE_CLAUDE);
		expect(lines.map((line) => line.kind)).toEqual(["closed"]);
		expect(lines[0]).toMatchObject({ how: "other_session", bySessionId: CALLER });
	});

	it("answers already closed on a repeat and appends nothing", async () => {
		await openLog(OTHER_LOG);
		await endSession({ root: project, input: { sessionId: OTHER_LOG } });

		expect(await endSession({ root: project, input: { sessionId: OTHER_LOG } })).toBe(
			`${OTHER_LOG} is already closed; nothing changed`,
		);
		expect(await readLines(OTHER_LOG)).toHaveLength(2);
	});

	it("answers unknown session for an id nothing carries", async () => {
		expect(await endSession({ root: project, input: { sessionId: OTHER_LOG } })).toBe(`unknown session ${OTHER_LOG}`);
	});

	it("deletes no log and no presence file", async () => {
		await openLog(OTHER_LOG);
		await putPresence(OTHER_CLAUDE, { sessionId: OTHER_LOG });
		const presenceDir = path.dirname(resolvePresenceFile({ projectKey, claudeSessionId: OTHER_CLAUDE }));
		const before = await readdir(presenceDir);

		await endSession({ root: project, input: { sessionId: OTHER_LOG } });

		expect((await readdir(presenceDir)).sort()).toEqual(before.sort());
		expect(await readdir(project)).toEqual([]);
	});
});
