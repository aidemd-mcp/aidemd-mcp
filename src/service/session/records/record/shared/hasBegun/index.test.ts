import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, homedir: vi.fn(() => actual.homedir()) };
});

import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveEventLog from "@/util/runtimePaths/resolveEventLog/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import type { ProcessSession } from "@/service/session/records/types/index.js";

type HasBegun = typeof import("./index.js").default;

let hasBegun: HasBegun;
let home: string;
let appData: string;
let project: string;

function sessionOf({ sessionId, beganRecorded }: { sessionId: string; beganRecorded: boolean }): ProcessSession {
	return {
		sessionId,
		claudeSessionId: null,
		pid: 1,
		beganRecorded,
		nextSeq: () => 1,
		enqueue: (write) => write(),
	};
}

async function startLog(logId: string): Promise<string> {
	const { projectKey } = resolve({ projectRoot: project });
	await createLog({
		projectKey,
		logId,
		line: build({ logId, pid: 1, now: Date.now() - 1000, fields: { kind: "started", by: "hook" } }),
	});
	return resolveEventLog({ projectRoot: project, sessionId: logId });
}

beforeEach(async () => {
	vi.resetModules();
	hasBegun = (await import("./index.js")).default;
	home = await mkdtemp(path.join(tmpdir(), "aide-hasbegun-home-"));
	appData = await mkdtemp(path.join(tmpdir(), "aide-hasbegun-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-hasbegun-project-"));
	vi.mocked((await import("node:os")).homedir).mockReturnValue(home);
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await Promise.all([home, appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("hasBegun", () => {
	it("answers true for a session that already recorded its begin, without reading the log", async () => {
		const session = sessionOf({ sessionId: "never-written", beganRecorded: true });

		expect(await hasBegun({ projectRoot: project, session })).toBe(true);
	});

	it("answers true when the session's log holds an orchestration_began for its id", async () => {
		const logId = "log-with-began";
		const file = await startLog(logId);
		const began = { v: 2, ts: new Date().toISOString(), sessionId: logId, seq: 2, pid: 1, kind: "orchestration_began" };
		await writeFile(file, (await readFile(file, "utf-8")) + JSON.stringify(began) + "\n");

		expect(await hasBegun({ projectRoot: project, session: sessionOf({ sessionId: logId, beganRecorded: false }) })).toBe(true);
	});

	it("answers false when the log holds no orchestration_began", async () => {
		const logId = "log-without-began";
		await startLog(logId);

		expect(await hasBegun({ projectRoot: project, session: sessionOf({ sessionId: logId, beganRecorded: false }) })).toBe(false);
	});

	it("answers false when there is no log", async () => {
		expect(await hasBegun({ projectRoot: project, session: sessionOf({ sessionId: "no-log", beganRecorded: false }) })).toBe(false);
	});

	it("never changes beganRecorded, whatever it answers", async () => {
		const logId = "log-cache-check";
		const file = await startLog(logId);
		const began = { v: 2, ts: new Date().toISOString(), sessionId: logId, seq: 2, pid: 1, kind: "orchestration_began" };
		await writeFile(file, (await readFile(file, "utf-8")) + JSON.stringify(began) + "\n");
		const session = sessionOf({ sessionId: logId, beganRecorded: false });

		expect(await hasBegun({ projectRoot: project, session })).toBe(true);
		expect(session.beganRecorded).toBe(false);
	});
});
