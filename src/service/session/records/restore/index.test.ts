import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, homedir: vi.fn(() => actual.homedir()) };
});

import { homedir } from "node:os";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveEventLog from "@/util/runtimePaths/resolveEventLog/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import create from "@/util/runtimePaths/create/index.js";
import archiveSession from "@/service/session/records/archive/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import readIndex from "@/service/session/records/shared/statusIndex/readIndex/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import restoreSession from "./index.js";

const mockHomedir = vi.mocked(homedir);

const NOW = Date.parse("2026-11-22T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const SESSION_A = "20261122T090000000Z-aaaaaa";

let home: string;
let appData: string;
let project: string;

function makeLine(sessionId: string, ageMs: number): string {
	return (
		JSON.stringify({
			v: 1,
			ts: new Date(NOW - ageMs).toISOString(),
			sessionId,
			seq: 1,
			pid: 4242,
			kind: "release",
			version: "1.0.0",
		}) + "\n"
	);
}

async function writeSession(sessionId: string): Promise<string> {
	const { eventsFolder } = resolve({ projectRoot: project });
	await mkdir(eventsFolder, { recursive: true });
	const file = resolveEventLog({ projectRoot: project, sessionId });
	await writeFile(file, makeLine(sessionId, 2 * HOUR), "utf-8");
	return file;
}

/** A closed log (started, then closed) under SESSION_A, made through the records' own writers. */
async function writeClosedLog(projectKey: string): Promise<string> {
	const line = (fields: Parameters<typeof build>[0]["fields"], tick: number) =>
		build({ logId: SESSION_A, pid: 4242, now: NOW - 2 * HOUR + tick * 1000, fields });
	expect(await createLog({ projectKey, logId: SESSION_A, line: line({ kind: "started", by: "hook" }, 0) })).toBe("created");
	expect(await appendStatus({ projectKey, logId: SESSION_A, line: line({ kind: "closed", how: "end_hook" }, 1) })).toBe(true);
	return resolveEventLog({ projectRoot: project, sessionId: SESSION_A });
}

beforeEach(async () => {
	vi.clearAllMocks();
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	home = await mkdtemp(path.join(tmpdir(), "aide-restore-home-"));
	appData = await mkdtemp(path.join(tmpdir(), "aide-restore-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-restore-project-"));
	mockHomedir.mockReturnValue(home);
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	await Promise.all([home, appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("restoreSession", () => {
	it("moves an archived log back, byte for byte, and returns the session", async () => {
		const { projectKey } = await create({ projectRoot: project });
		const file = await writeClosedLog(projectKey);
		const before = await readFile(file, "utf-8");
		expect(await archiveSession({ projectKey, sessionId: SESSION_A })).toEqual({ outcome: "archived" });
		expect((await readIndex({ projectKey }))?.logs[SESSION_A]).toBeUndefined();

		const result = await restoreSession({ projectKey, sessionId: SESSION_A });

		expect(result.outcome).toBe("restored");
		if (result.outcome !== "restored") return;
		expect(result.session.sessionId).toBe(SESSION_A);
		expect(result.session.liveness).toMatchObject({ state: "ended", closedHow: "end_hook" });
		expect(result.session.events).toHaveLength(2);
		expect((await readIndex({ projectKey }))?.logs[SESSION_A]).toMatchObject({ status: "closed", closedHow: "end_hook" });
		expect(await readFile(file, "utf-8")).toBe(before);
		expect(existsSync(resolveArchivedLog({ projectKey, sessionId: SESSION_A }))).toBe(false);
	});

	it("reports a session that is not archived as not-found", async () => {
		await writeSession(SESSION_A);
		const { projectKey } = resolve({ projectRoot: project });

		expect(await restoreSession({ projectKey, sessionId: SESSION_A })).toEqual({ outcome: "not-found" });
	});

	it("refuses to overwrite a log with the same id in the events folder", async () => {
		const file = await writeSession(SESSION_A);
		const { projectKey } = resolve({ projectRoot: project });
		const archived = resolveArchivedLog({ projectKey, sessionId: SESSION_A });
		await mkdir(path.dirname(archived), { recursive: true });
		await writeFile(archived, "archived copy\n", "utf-8");

		expect(await restoreSession({ projectKey, sessionId: SESSION_A })).toEqual({ outcome: "exists" });
		expect(existsSync(archived)).toBe(true);
		expect(await readFile(file, "utf-8")).toBe(makeLine(SESSION_A, 2 * HOUR));
	});

	it("rejects an unsafe id as invalid-id", async () => {
		const { projectKey } = resolve({ projectRoot: project });

		expect((await restoreSession({ projectKey, sessionId: "../x" })).outcome).toBe("invalid-id");
	});
});
