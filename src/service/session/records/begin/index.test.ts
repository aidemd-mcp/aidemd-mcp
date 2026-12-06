import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, homedir: vi.fn(() => actual.homedir()) };
});

import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveEventLog from "@/util/runtimePaths/resolveEventLog/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import type { ObserverEvent } from "@/service/session/records/shared/schema/index.js";

type Begin = typeof import("./index.js").default;
type GetSession = typeof import("../record/session/index.js").default;

let begin: Begin;
let getSession: GetSession;
let home: string;
let appData: string;
let project: string;

async function readEvents(): Promise<ObserverEvent[]> {
	const file = resolveEventLog({ projectRoot: project, sessionId: getSession().sessionId });
	const content = await readFile(file, "utf-8");
	return content
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line) as ObserverEvent);
}

/** Makes the session's log the way its SessionStart hook does: one `started { by: "hook" }` line. */
async function hookCreatesLog(): Promise<string> {
	const { projectKey } = resolve({ projectRoot: project });
	const logId = getSession().sessionId;
	const line = build({ logId, pid: 1, now: Date.now() - 1000, fields: { kind: "started", by: "hook" } });
	expect(await createLog({ projectKey, logId, line })).toBe("created");
	return projectKey;
}

beforeEach(async () => {
	vi.resetModules();
	begin = (await import("./index.js")).default;
	getSession = (await import("../record/session/index.js")).default;

	home = await mkdtemp(path.join(tmpdir(), "aide-begin-home-"));
	appData = await mkdtemp(path.join(tmpdir(), "aide-begin-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-begin-project-"));
	vi.mocked((await import("node:os")).homedir).mockReturnValue(home);
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	expect(await readdir(project)).toEqual([]);
	vi.unstubAllEnvs();
	await Promise.all([home, appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("begin", () => {
	it("appends one orchestration_began to the hook's log and writes no second started", async () => {
		await hookCreatesLog();

		const outcome = await begin({ projectRoot: project, details: { projectRoot: "/work/app", kanbanTag: "app" } });

		expect(outcome).toEqual({ outcome: "recorded", created: false, sessionId: getSession().sessionId });
		const events = await readEvents();
		expect(events.map((event) => event.kind)).toEqual(["started", "orchestration_began"]);
		expect(events[1]).toMatchObject({ projectRoot: "/work/app", kanbanTag: "app", sessionId: getSession().sessionId });
		expect(getSession().beganRecorded).toBe(true);
	});

	it("creates the log with started{server} first when no hook did, then records the start", async () => {
		const outcome = await begin({ projectRoot: project, details: { kanbanTag: "app" } });

		expect(outcome).toEqual({ outcome: "recorded", created: true, sessionId: getSession().sessionId });
		const events = await readEvents();
		expect(events.map((event) => event.kind)).toEqual(["started", "orchestration_began"]);
		expect(events[0]).toMatchObject({ kind: "started", by: "server" });
		expect(events[1]!.seq).toBeGreaterThan(events[0]!.seq);
	});

	it("stores exactly the given fields: none are inferred", async () => {
		await begin({ projectRoot: project, details: {} });

		const [, began] = await readEvents();
		expect(Object.keys(began!).sort()).toEqual(["kind", "pid", "seq", "sessionId", "ts", "v"]);
	});

	it("records nothing on a second begin, and the first fields win", async () => {
		await begin({ projectRoot: project, details: { kanbanTag: "first" } });

		const outcome = await begin({ projectRoot: project, details: { kanbanTag: "second" } });

		expect(outcome).toEqual({ outcome: "already-began", created: false, sessionId: getSession().sessionId });
		const events = await readEvents();
		expect(events.filter((event) => event.kind === "orchestration_began")).toHaveLength(1);
		expect(events.find((event) => event.kind === "orchestration_began")).toMatchObject({ kanbanTag: "first" });
	});

	it("reads an earlier process's orchestration_began from the log and records no second", async () => {
		const projectKey = await hookCreatesLog();
		const logId = getSession().sessionId;
		const file = resolveEventLog({ projectRoot: project, sessionId: logId });
		const began = { v: 2, ts: new Date().toISOString(), sessionId: logId, seq: 9, pid: 1, kind: "orchestration_began", kanbanTag: "old" };
		await writeFile(file, (await readFile(file, "utf-8")) + JSON.stringify(began) + "\n");
		expect(projectKey).toBeTruthy();
		expect(getSession().beganRecorded).toBe(false);

		const outcome = await begin({ projectRoot: project, details: { kanbanTag: "new" } });

		expect(outcome.outcome).toBe("already-began");
		expect(getSession().beganRecorded).toBe(true);
		expect((await readEvents()).filter((event) => event.kind === "orchestration_began")).toHaveLength(1);
	});

	it("does not treat an old session_started line as a start", async () => {
		await hookCreatesLog();
		const logId = getSession().sessionId;
		const file = resolveEventLog({ projectRoot: project, sessionId: logId });
		const old = { v: 2, ts: new Date().toISOString(), sessionId: logId, seq: 9, pid: 1, kind: "session_started" };
		await writeFile(file, (await readFile(file, "utf-8")) + JSON.stringify(old) + "\n");

		const outcome = await begin({ projectRoot: project, details: {} });

		expect(outcome.outcome).toBe("recorded");
	});

	it("restores an archived log before recording", async () => {
		const projectKey = await hookCreatesLog();
		const logId = getSession().sessionId;
		const archived = resolveArchivedLog({ projectKey, sessionId: logId });
		await mkdir(path.dirname(archived), { recursive: true });
		await rename(resolveEventLog({ projectRoot: project, sessionId: logId }), archived);

		const outcome = await begin({ projectRoot: project, details: {} });

		expect(outcome.outcome).toBe("recorded");
		expect((await readEvents()).map((event) => event.kind)).toEqual(["started", "orchestration_began"]);
	});

	it("is write-failed with the issue for invalid details, and writes nothing", async () => {
		const outcome = await begin({
			projectRoot: project,
			details: { brainPath: "/x" } as unknown as { projectRoot?: string },
		});

		expect(outcome.outcome).toBe("write-failed");
		expect(outcome.detail).toBeTruthy();
		expect(outcome.created).toBe(false);
		expect(outcome.sessionId).toBe(getSession().sessionId);
		const { eventsFolder } = resolve({ projectRoot: project });
		await expect(readdir(eventsFolder)).rejects.toThrow();
	});

	it("resolves write-failed, never rejects, for a relative projectRoot", async () => {
		const outcome = await begin({ projectRoot: "relative/path", details: {} });

		expect(outcome.outcome).toBe("write-failed");
		expect(outcome.sessionId).toBe(getSession().sessionId);
	});
});
