import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import readLog from "./index.js";

const KEY = "alpha-3f9a2c";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;

function started(): string {
	return JSON.stringify(build({ logId: "conv", pid: 1, now: NOW, fields: { kind: "started", by: "hook" } }));
}

function closed(): string {
	return JSON.stringify(build({ logId: "conv", pid: 1, now: NOW + 1000, fields: { kind: "closed", how: "end_hook" } }));
}

async function writeIn(file: string, lines: string[]): Promise<void> {
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, lines.map((line) => `${line}\n`).join(""), "utf-8");
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-read-log-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("readLog", () => {
	it("is null for a log in neither folder and for an unsafe id", async () => {
		expect(await readLog({ projectKey: KEY, logId: "conv" })).toBeNull();
		expect(await readLog({ projectKey: KEY, logId: "../escape" })).toBeNull();
	});

	it("reads a live log with its events and a judged liveness", async () => {
		await writeIn(resolveSessionLog({ projectKey: KEY, sessionId: "conv" }), [started()]);

		const log = await readLog({ projectKey: KEY, logId: "conv", now: NOW + 60_000 });

		expect(log?.sessionId).toBe("conv");
		expect(log?.events.map((event) => event.kind)).toEqual(["started"]);
		expect(log?.liveness.state).toBe("working");
	});

	it("reads an archived log, judged ended by its closed line", async () => {
		await writeIn(resolveArchivedLog({ projectKey: KEY, sessionId: "conv" }), [started(), closed()]);

		const log = await readLog({ projectKey: KEY, logId: "conv", now: NOW + 60_000 });

		expect(log?.events.map((event) => event.kind)).toEqual(["started", "closed"]);
		expect(log?.liveness).toMatchObject({ state: "ended", closedHow: "end_hook" });
	});
});
