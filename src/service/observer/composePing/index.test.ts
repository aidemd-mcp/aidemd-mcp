import { describe, it, expect, expectTypeOf, vi, beforeEach, afterEach } from "vitest";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { phases } from "@aidemd-mcp/telemetry-contract";
import check from "@aidemd-mcp/telemetry-contract/check";

import type { SessionLog } from "@/service/session/records/types/index.js";
import type { ComposePing, RuntimeFacts, UsagePayload } from "@/service/telemetry/types/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import resolveTelemetry from "@/util/runtimePaths/resolveTelemetry/index.js";

const readerFailure = vi.hoisted(() => ({ error: undefined as Error | undefined }));

vi.mock("./readSessionLogs/index.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./readSessionLogs/index.js")>();
	return {
		default: async (): Promise<SessionLog[][]> => {
			if (readerFailure.error) throw readerFailure.error;
			return actual.default();
		},
	};
});

vi.mock("@/service/telemetry/shared/describeRuntime/index.js", () => ({
	default: async (): Promise<RuntimeFacts> => ({ aidemdVersion: "0.26.0", launch: "global", os: "linux", node: 22 }),
}));

import composePing from "./index.js";

const KEY_A = "alpha-3f9a2c";
const KEY_B = "bravo-7d41e0";
const S1 = "20261203T100000000Z-aaaaaa";
const S2 = "20261203T110000000Z-bbbbbb";
const S3 = "20261202T230000000Z-cccccc";
const DAY = "2026-12-03";
const NOW = "2026-12-04T10:00:00.000Z";
const INSTALL_ID = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const VERSION_2_KEYS = [
	"schema",
	"installId",
	"day",
	"aidemdVersion",
	"launch",
	"os",
	"node",
	"sessions",
	"phases",
	"qa",
	"toolCalls",
	"agents",
	"sessionLength",
	"phasesPerSession",
	"phaseDurations",
	"projects",
	"sessionsPerProject",
];

let home: string;
let root: string;

type EventSpec = { seq: number; ts: string; kind: string; [field: string]: unknown };

function makeLines(sessionId: string, events: EventSpec[]): string {
	return events.map((event) => JSON.stringify({ v: 2, sessionId, pid: 4242, ...event })).join("\n") + "\n";
}

const phaseFields = { pipeline: "p", agent: "a", module: "m" };

async function writeAt(file: string, content: string): Promise<void> {
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, content, "utf-8");
}

async function writeLive(projectKey: string, sessionId: string, events: EventSpec[]): Promise<void> {
	await writeAt(resolveSessionLog({ projectKey, sessionId }), makeLines(sessionId, events));
}

async function writeArchived(projectKey: string, sessionId: string, events: EventSpec[]): Promise<void> {
	await writeAt(resolveArchivedLog({ projectKey, sessionId }), makeLines(sessionId, events));
}

async function writeTally(day: string, lines: string[]): Promise<void> {
	await writeAt(path.join(resolveTelemetry().tallyFolder, day, "1.jsonl"), lines.join("\n") + "\n");
}

/** The spec's example: S1 split live/archived in project A, S2 archive-only in project B, plus a tally. */
async function writeExampleDay(): Promise<void> {
	await writeLive(KEY_A, S1, [
		{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "orchestration_began" },
		{ seq: 2, ts: "2026-12-03T10:00:00.000Z", kind: "phase_started", phase: "plan", ...phaseFields },
		{ seq: 3, ts: "2026-12-03T10:04:00.000Z", kind: "phase_finished", phase: "plan", ...phaseFields },
		{ seq: 4, ts: "2026-12-03T10:04:00.000Z", kind: "phase_started", phase: "build", ...phaseFields },
	]);
	await writeArchived(KEY_A, S1, [
		{ seq: 3, ts: "2026-12-03T10:04:00.000Z", kind: "phase_finished", phase: "plan", ...phaseFields },
		{ seq: 4, ts: "2026-12-03T10:04:00.000Z", kind: "phase_started", phase: "build", ...phaseFields },
		{ seq: 5, ts: "2026-12-03T10:24:00.000Z", kind: "phase_finished", phase: "build", ...phaseFields },
		{ seq: 6, ts: "2026-12-03T10:24:00.000Z", kind: "prompt", text: "done" },
	]);
	await writeArchived(KEY_B, S2, [
		{ seq: 1, ts: "2026-12-03T11:00:00.000Z", kind: "orchestration_began" },
		{ seq: 2, ts: "2026-12-03T11:01:00.000Z", kind: "qa_verdict", pipeline: "p", module: "m", verdict: "passed" },
	]);
	await writeTally(DAY, [
		JSON.stringify({ tool: "aide_read" }),
		JSON.stringify({ tool: "aide_read" }),
		JSON.stringify({ tool: "aide_read" }),
		JSON.stringify({ agent: "claude-code" }),
	]);
}

async function snapshot(folder: string): Promise<Record<string, string>> {
	const result: Record<string, string> = {};
	for (const entry of await readdir(folder, { withFileTypes: true })) {
		const full = path.join(folder, entry.name);
		if (entry.isDirectory()) {
			Object.assign(result, await snapshot(full));
			continue;
		}
		const [info, bytes] = await Promise.all([stat(full), readFile(full)]);
		const hash = createHash("sha256").update(bytes).digest("hex");
		result[path.relative(root, full)] = `${info.size}:${hash}:${info.mtimeMs}`;
	}
	return result;
}

beforeEach(async () => {
	home = await mkdtemp(path.join(tmpdir(), "aide-compose-ping-"));
	root = path.join(home, "aidemd");
	vi.stubEnv("AIDEMD_HOME", root);
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date(NOW));
});

afterEach(async () => {
	readerFailure.error = undefined;
	vi.useRealTimers();
	vi.unstubAllEnvs();
	await rm(home, { recursive: true, force: true });
});

describe("composePing", () => {
	it("counts the spec's example day: S1 once across its live and archived logs, S2 from the archive, the tally folded in", async () => {
		await writeExampleDay();

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(2);
		expect(payload.phases.plan).toBe(1);
		expect(payload.phases.build).toBe(1);
		expect(payload.qa).toEqual({ passed: 1, issues: 0 });
		expect(payload.toolCalls.aide_read).toBe(3);
		expect(payload.agents["claude-code"]).toBe(1);
		expect(payload.phaseDurations.plan["1-5m"]).toBe(1);
		expect(payload.phaseDurations.build["15-60m"]).toBe(1);
		expect(payload.projects).toBe(2);
		expect(payload.sessionsPerProject["1"]).toBe(2);
	});

	it("counts two sessions of one project as one project with two sessions", async () => {
		await writeLive(KEY_A, S1, [{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "orchestration_began" }]);
		await writeLive(KEY_A, S2, [{ seq: 1, ts: "2026-12-03T11:00:00.000Z", kind: "orchestration_began" }]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.projects).toBe(1);
		expect(payload.sessionsPerProject["2-3"]).toBe(1);
		expect(payload.sessionsPerProject["1"]).toBe(0);
	});

	it("composes a payload with a real install id that passes the contract's check", async () => {
		await writeExampleDay();

		const payload = await composePing({ day: DAY, installId: INSTALL_ID });

		expect(check(payload)).toMatchObject({ data: expect.anything() });
	});

	it("does not count a session whose first event is on the day before", async () => {
		await writeExampleDay();
		await writeLive(KEY_A, S3, [
			{ seq: 1, ts: "2026-12-02T23:00:00.000Z", kind: "orchestration_began" },
			{ seq: 2, ts: "2026-12-03T00:30:00.000Z", kind: "phase_started", phase: "fix", ...phaseFields },
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(2);
		expect(payload.phases.fix).toBe(0);
	});

	it("keys phases and phaseDurations by exactly the contract's phases", async () => {
		await writeExampleDay();

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(Object.keys(payload.phases)).toEqual([...phases]);
		expect(Object.keys(payload.phaseDurations)).toEqual([...phases]);
	});

	it("gives deep-equal payloads for two calls on the same day", async () => {
		await writeExampleDay();

		const first = await composePing({ day: DAY, installId: "install-1" });
		const second = await composePing({ day: DAY, installId: "install-1" });

		expect(second).toEqual(first);
	});

	it.each([
		["today", "2026-12-04"],
		["a future day", "2026-12-25"],
		["a day that does not exist", "2026-02-30"],
		["text that is not a date", "tally"],
	])("rejects %s before reading anything", async (_label, day) => {
		await expect(composePing({ day, installId: "install-1" })).rejects.toThrow("not a finished UTC day");

		expect(existsSync(root)).toBe(false);
	});

	it("leaves every file as it was and prunes no old tally day", async () => {
		await writeExampleDay();
		await writeTally("2026-11-01", [JSON.stringify({ tool: "aide_read" })]);
		const before = await snapshot(root);

		await composePing({ day: DAY, installId: "install-1" });

		expect(await snapshot(root)).toEqual(before);
		expect(existsSync(path.join(resolveTelemetry().tallyFolder, "2026-11-01"))).toBe(true);
	});

	it("carries no path, name or log text, and exactly the version 2 keys", async () => {
		const secrets = ["C:/secret/projectRoot", "secret-task-slug", "src/secret/modulePath", "secret prompt text", "secret summary text"];
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "orchestration_began", projectRoot: secrets[0] },
			{ seq: 2, ts: "2026-12-03T10:01:00.000Z", kind: "prompt", text: secrets[3] },
			{ seq: 3, ts: "2026-12-03T10:02:00.000Z", kind: "task", slug: secrets[1], action: "picked" },
			{ seq: 4, ts: "2026-12-03T10:03:00.000Z", kind: "phase_started", phase: "build", pipeline: "p", agent: "a", module: secrets[2] },
			{
				seq: 5,
				ts: "2026-12-03T10:10:00.000Z",
				kind: "phase_finished",
				phase: "build",
				pipeline: "p",
				agent: "a",
				module: secrets[2],
				summary: secrets[4],
			},
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(1);
		const text = JSON.stringify(payload);
		for (const secret of secrets) expect(text).not.toContain(secret);
		expect(Object.keys(payload)).toEqual(VERSION_2_KEYS);
	});

	it("does not count a conversation whose log holds only the hook's started and closed lines", async () => {
		await writeExampleDay();
		await writeLive(KEY_A, S3, [
			{ seq: 1, ts: "2026-12-03T12:00:00.000Z", kind: "started", by: "hook" },
			{ seq: 2, ts: "2026-12-03T12:30:00.000Z", kind: "closed", how: "end_hook" },
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(2);
	});

	it("counts a session once when started precedes orchestration_began and its reports", async () => {
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "started", by: "hook" },
			{ seq: 2, ts: "2026-12-03T10:01:00.000Z", kind: "orchestration_began" },
			{ seq: 3, ts: "2026-12-03T10:02:00.000Z", kind: "phase_started", phase: "plan", ...phaseFields },
			{ seq: 4, ts: "2026-12-03T10:06:00.000Z", kind: "phase_finished", phase: "plan", ...phaseFields },
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(1);
		expect(payload.phases.plan).toBe(1);
	});

	it("does not count a pre-release log whose only start line is the retired session_started", async () => {
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "session_started", projectRoot: "C:/old" },
			{ seq: 2, ts: "2026-12-03T10:02:00.000Z", kind: "phase_started", phase: "plan", ...phaseFields },
			{ seq: 3, ts: "2026-12-03T10:06:00.000Z", kind: "phase_finished", phase: "plan", ...phaseFields },
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(0);
		expect(payload.phases.plan).toBe(0);
	});

	it("measures a resumed conversation from its first to its last line, the guard's closed, reopened and compacted lines included", async () => {
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "orchestration_began" },
			{ seq: 2, ts: "2026-12-03T10:02:00.000Z", kind: "phase_started", phase: "plan", ...phaseFields },
			{ seq: 3, ts: "2026-12-03T10:06:00.000Z", kind: "phase_finished", phase: "plan", ...phaseFields },
			{ seq: 4, ts: "2026-12-03T14:00:00.000Z", kind: "closed", how: "end_hook" },
			{ seq: 5, ts: "2026-12-03T15:00:00.000Z", kind: "reopened", by: "report" },
			{ seq: 6, ts: "2026-12-03T16:00:00.000Z", kind: "compacted" },
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(1);
		expect(payload.sessionLength["3h+"]).toBe(1);
		expect(Object.entries(payload.sessionLength).filter(([key, count]) => key !== "3h+" && count !== 0)).toEqual([]);
		expect(payload.phases.plan).toBe(1);
		expect(payload.phasesPerSession["1-2"]).toBe(1);
		expect(payload.qa).toEqual({ passed: 0, issues: 0 });
		expect(payload.toolCalls).toEqual(Object.fromEntries(Object.keys(payload.toolCalls).map((key) => [key, 0])));
	});

	it("adds nothing for a conversation of only started, closed and compacted lines", async () => {
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "started", by: "hook" },
			{ seq: 2, ts: "2026-12-03T11:00:00.000Z", kind: "closed", how: "end_hook" },
			{ seq: 3, ts: "2026-12-03T12:00:00.000Z", kind: "compacted" },
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessions).toBe(0);
		expect(payload.projects).toBe(0);
		expect(Object.values(payload.sessionLength).every((count) => count === 0)).toBe(true);
	});

	it("counts a session on the day of its first recorded event, a hook started line the night before included", async () => {
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-02T23:58:00.000Z", kind: "started", by: "hook" },
			{ seq: 2, ts: "2026-12-03T00:05:00.000Z", kind: "orchestration_began" },
		]);

		const onDay = await composePing({ day: DAY, installId: "install-1" });
		const dayBefore = await composePing({ day: "2026-12-02", installId: "install-1" });

		expect(onDay.sessions).toBe(0);
		expect(dayBefore.sessions).toBe(1);
	});

	it("measures a session from its started line, 30 minutes here", async () => {
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "started", by: "hook" },
			{ seq: 2, ts: "2026-12-03T10:20:00.000Z", kind: "orchestration_began" },
			{ seq: 3, ts: "2026-12-03T10:30:00.000Z", kind: "prompt", text: "x" },
		]);

		const payload = await composePing({ day: DAY, installId: "install-1" });

		expect(payload.sessionLength["15-60m"]).toBe(1);
		expect(payload.sessionLength["5-15m"]).toBe(0);
	});

	it("a held session's halted and halt_cleared lines lengthen it and change nothing else", async () => {
		await writeExampleDay();
		const without = await composePing({ day: DAY, installId: "install-1" });
		await writeLive(KEY_A, S1, [
			{ seq: 1, ts: "2026-12-03T10:00:00.000Z", kind: "orchestration_began" },
			{ seq: 2, ts: "2026-12-03T10:00:00.000Z", kind: "phase_started", phase: "plan", ...phaseFields },
			{ seq: 3, ts: "2026-12-03T10:04:00.000Z", kind: "phase_finished", phase: "plan", ...phaseFields },
			{ seq: 4, ts: "2026-12-03T10:04:00.000Z", kind: "phase_started", phase: "build", ...phaseFields },
			{ seq: 7, ts: "2026-12-03T18:00:00.000Z", kind: "halted", holders: [{ sessionId: S2 }] },
			{ seq: 8, ts: "2026-12-03T19:00:00.000Z", kind: "halt_cleared", holders: [{ sessionId: S2 }] },
		]);

		const withHold = await composePing({ day: DAY, installId: "install-1" });

		expect({ ...withHold, sessionLength: undefined }).toEqual({ ...without, sessionLength: undefined });
		expect(without.sessionLength["15-60m"]).toBe(1);
		expect(withHold.sessionLength["3h+"]).toBe(1);
		expect(withHold.sessionLength["15-60m"]).toBe(0);
		const total = (lengths: Record<string, number>) => Object.values(lengths).reduce((sum, count) => sum + count, 0);
		expect(total(without.sessionLength)).toBe(without.sessions);
		expect(total(withHold.sessionLength)).toBe(withHold.sessions);
	});

	it("carries a null install id through for the status preview", async () => {
		await writeExampleDay();

		const payload = await composePing({ day: DAY, installId: null });

		expect(payload.installId).toBeNull();
	});

	it("types the payload by the install id it was given and fits sendPing's ComposePing", () => {
		expectTypeOf(composePing({ day: DAY, installId: null })).resolves.toEqualTypeOf<UsagePayload<null>>();
		const installId: string = "install-1";
		expectTypeOf(composePing({ day: DAY, installId })).resolves.toEqualTypeOf<UsagePayload<string>>();
		expectTypeOf(composePing).toMatchTypeOf<ComposePing>();
	});

	it("rejects and writes nothing when the log reader rejects", async () => {
		await writeExampleDay();
		const before = await snapshot(root);
		readerFailure.error = new Error("read failed");

		await expect(composePing({ day: DAY, installId: "install-1" })).rejects.toThrow("read failed");

		expect(await snapshot(root)).toEqual(before);
	});
});
