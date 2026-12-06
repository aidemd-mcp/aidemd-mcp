import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import readArchive from "./index.js";

const KEY = "alpha-3f9a2c";
const SESSION_A = "20261122T090000000Z-aaaaaa";
const SESSION_B = "20261122T100000000Z-bbbbbb";

let appData: string;

function makeLine(sessionId: string): string {
	return (
		JSON.stringify({
			v: 1,
			ts: "2026-11-22T08:00:00.000Z",
			sessionId,
			seq: 1,
			pid: 4242,
			kind: "release",
			version: "1.0.0",
		}) + "\n"
	);
}

function makeClosedLine(sessionId: string): string {
	return (
		JSON.stringify({
			v: 2,
			ts: "2026-11-22T08:30:00.000Z",
			sessionId,
			seq: 2,
			pid: 4242,
			kind: "closed",
			how: "end_hook",
		}) + "\n"
	);
}

async function archive(sessionId: string, extra = ""): Promise<void> {
	const file = resolveArchivedLog({ projectKey: KEY, sessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, makeLine(sessionId) + extra, "utf-8");
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-read-archive-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("readArchive", () => {
	it("lists the project's archived sessions oldest first", async () => {
		await archive(SESSION_B);
		await archive(SESSION_A);

		const sessions = await readArchive({ projectKey: KEY });

		expect(sessions.map((session) => session.sessionId)).toEqual([SESSION_A, SESSION_B]);
		expect(sessions.every((session) => !session.unreadable)).toBe(true);
	});

	it("carries each session's liveness: a closed status line reads ended, a log with none reads working", async () => {
		await archive(SESSION_A, makeClosedLine(SESSION_A));
		await archive(SESSION_B);

		const sessions = await readArchive({ projectKey: KEY });

		expect(sessions.map((session) => session.liveness.state)).toEqual(["ended", "working"]);
		expect(sessions[0]!.liveness.closedHow).toBe("end_hook");
	});

	it("skips files that are not safe session logs", async () => {
		await archive(SESSION_A);
		const folder = path.dirname(resolveArchivedLog({ projectKey: KEY, sessionId: SESSION_A }));
		await writeFile(path.join(folder, ".hidden.jsonl"), "x", "utf-8");
		await writeFile(path.join(folder, "notes.txt"), "x", "utf-8");

		expect((await readArchive({ projectKey: KEY })).map((session) => session.sessionId)).toEqual([SESSION_A]);
	});

	it("answers [] for a project with no archive and for an unsafe key, creating nothing", async () => {
		expect(await readArchive({ projectKey: KEY })).toEqual([]);
		expect(await readArchive({ projectKey: "../x" })).toEqual([]);
		expect(await readdir(appData)).toEqual([]);
	});
});
