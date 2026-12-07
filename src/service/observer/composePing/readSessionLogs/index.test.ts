import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import readSessionLogs from "./index.js";

const KEY_A = "alpha-3f9a2c";
const KEY_B = "bravo-7d41e0";
const SESSION_1 = "20261122T090000000Z-aaaaaa";
const SESSION_2 = "20261122T100000000Z-bbbbbb";

let home: string;
let root: string;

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

async function writeAt(file: string, content: string): Promise<void> {
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, content, "utf-8");
}

async function live(projectKey: string, sessionId: string): Promise<void> {
	await writeAt(resolveSessionLog({ projectKey, sessionId }), makeLine(sessionId));
}

async function archived(projectKey: string, sessionId: string): Promise<void> {
	await writeAt(resolveArchivedLog({ projectKey, sessionId }), makeLine(sessionId));
}

async function snapshot(folder: string): Promise<Record<string, string>> {
	const result: Record<string, string> = {};
	const entries = await readdir(folder, { withFileTypes: true });
	for (const entry of entries) {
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
	home = await mkdtemp(path.join(tmpdir(), "aide-read-session-logs-"));
	root = path.join(home, "aidemd");
	vi.stubEnv("AIDEMD_HOME", root);
});

afterEach(async () => {
	vi.doUnmock("@/service/session/records/readArchive/index.js");
	vi.resetModules();
	vi.unstubAllEnvs();
	await rm(home, { recursive: true, force: true });
});

describe("readSessionLogs", () => {
	it("returns the sessions of a live-only project and of an archive-only project", async () => {
		await live(KEY_A, SESSION_1);
		await archived(KEY_B, SESSION_2);

		const projects = await readSessionLogs();

		expect(projects).toHaveLength(2);
		expect(projects.flat().map((log) => log.sessionId).sort()).toEqual([SESSION_1, SESSION_2]);
	});

	it("returns a live session and an archived session of the same project in one array", async () => {
		await live(KEY_A, SESSION_1);
		await archived(KEY_A, SESSION_2);

		const projects = await readSessionLogs();

		expect(projects).toHaveLength(1);
		expect(projects[0].map((log) => log.sessionId).sort()).toEqual([SESSION_1, SESSION_2]);
	});

	it("returns one array per project and no project key anywhere in the logs", async () => {
		await live(KEY_A, SESSION_1);
		await archived(KEY_A, SESSION_2);
		await live(KEY_B, SESSION_2);

		const projects = await readSessionLogs();

		expect(projects.map((logs) => logs.length).sort()).toEqual([1, 2]);
		for (const log of projects.flat()) {
			expect(log).not.toHaveProperty("projectKey");
			expect(log).not.toHaveProperty("root");
			expect(JSON.stringify(log)).not.toContain(KEY_A);
			expect(JSON.stringify(log)).not.toContain(KEY_B);
		}
	});

	it("answers [] and does not create the app-data root when there is none", async () => {
		const projects = await readSessionLogs();

		expect(projects).toEqual([]);
		expect(existsSync(root)).toBe(false);
	});

	it("leaves every file byte-for-byte as it was, presence and ended marks included", async () => {
		await live(KEY_A, SESSION_1);
		await archived(KEY_A, SESSION_2);
		await archived(KEY_B, SESSION_1);
		await writeAt(
			path.join(root, KEY_A, "ended", `${SESSION_2}.json`),
			JSON.stringify({ v: 1, sessionId: SESSION_2, endedAt: "2026-11-22T09:30:00.000Z", endedBy: "user" }),
		);
		await writeAt(
			resolvePresenceFile({ projectKey: KEY_A, claudeSessionId: "claude-1" }),
			JSON.stringify({ v: 1, claudeSessionId: "claude-1", state: "working", at: "2026-11-22T08:30:00.000Z" }),
		);
		const before = await snapshot(root);

		await readSessionLogs();

		expect(await snapshot(root)).toEqual(before);
	});

	it("rejects with the reader's error when readArchive rejects for one project", async () => {
		await live(KEY_A, SESSION_1);
		await archived(KEY_B, SESSION_2);
		const failure = new Error("archive unreadable");
		vi.resetModules();
		vi.doMock("@/service/session/records/readArchive/index.js", () => ({
			default: vi.fn(async ({ projectKey }: { projectKey: string }) => {
				if (projectKey === KEY_B) throw failure;
				return [];
			}),
		}));
		const { default: mockedReadSessionLogs } = await import("./index.js");

		await expect(mockedReadSessionLogs()).rejects.toBe(failure);
	});
});
