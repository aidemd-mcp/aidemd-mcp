import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, homedir: vi.fn(() => actual.homedir()) };
});
vi.mock("@/util/isProcessRunning/index.js", () => ({ default: vi.fn(() => true) }));

import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import resolveEventLog from "@/util/runtimePaths/resolveEventLog/index.js";
import createLog from "../../shared/createLog/index.js";
import appendStatus from "../../shared/appendStatus/index.js";
import { build } from "../../shared/statusLine/index.js";
import { schema } from "../../shared/schema/index.js";
import type { ObserverEvent } from "../../shared/schema/index.js";

type Allow = typeof import("./index.js").default;
type Record = typeof import("../index.js").default;
type Begin = typeof import("../../begin/index.js").default;
type Read = typeof import("../../read/index.js").default;
type GetSession = typeof import("../session/index.js").default;

let allow: Allow;
let record: Record;
let begin: Begin;
let read: Read;
let getSession: GetSession;
let home: string;
let appData: string;
let project: string;
let server: Server;
let received: string[];
let atRequest: (body: string) => Promise<void>;

async function writeObserverRecord(): Promise<void> {
	const paths = resolveRoot();
	await mkdir(paths.root, { recursive: true });
	const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	await writeFile(paths.observerFile, JSON.stringify({ address, token: "t", pid: process.pid, version: "1.0.0" }));
}

async function readLines(): Promise<string[]> {
	const file = resolveEventLog({ projectRoot: project, sessionId: getSession().sessionId });
	const content = await readFile(file, "utf-8");
	return content.split("\n").filter((line) => line !== "");
}

beforeEach(async () => {
	vi.resetModules();
	allow = (await import("./index.js")).default;
	record = (await import("../index.js")).default;
	begin = (await import("../../begin/index.js")).default;
	read = (await import("../../read/index.js")).default;
	getSession = (await import("../session/index.js")).default;

	home = await mkdtemp(path.join(tmpdir(), "aide-allow-home-"));
	appData = await mkdtemp(path.join(tmpdir(), "aide-allow-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-allow-project-"));
	vi.mocked((await import("node:os")).homedir).mockReturnValue(home);
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));

	received = [];
	atRequest = async () => {};
	server = createServer((request, response) => {
		const chunks: Buffer[] = [];
		request.on("data", (chunk: Buffer) => chunks.push(chunk));
		request.on("end", () => {
			const body = Buffer.concat(chunks).toString("utf-8");
			received.push(body);
			void atRequest(body).then(() => response.writeHead(200).end("ok"));
		});
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});

afterEach(async () => {
	expect(await readdir(project)).toEqual([]);
	server.closeAllConnections();
	await new Promise<void>((done) => server.close(() => done()));
	vi.unstubAllEnvs();
	await Promise.all([home, appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("allow", () => {
	it("is not-started before any orchestration_began: nothing written, no log file", async () => {
		await writeObserverRecord();

		const outcome = await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "contract" });

		expect(outcome).toEqual({ logged: "not-started", delivered: false });
		expect(received).toEqual([]);
		const paths = resolve({ projectRoot: project });
		await expect(readdir(paths.eventsFolder)).rejects.toThrow();
	});

	it("records one folder_allowed line with the path, label, reason, details, the next seq and v 2, on disk before the observer hears of it", async () => {
		await begin({ projectRoot: project, details: {} });
		await writeObserverRecord();
		let linesAtRequest: string[] = [];
		atRequest = async () => {
			linesAtRequest = await readLines();
		};

		const outcome = await allow({
			projectRoot: project,
			folder: "/shared/docs",
			label: "Shared docs",
			reason: "user-request",
			details: "the user asked for it",
		});

		expect(outcome).toEqual({ logged: "written", delivered: true });
		const events = (await readLines()).map((line) => JSON.parse(line) as ObserverEvent);
		expect(events).toHaveLength(3);
		expect(events[2]).toMatchObject({
			kind: "folder_allowed",
			path: "/shared/docs",
			label: "Shared docs",
			reason: "user-request",
			details: "the user asked for it",
			sessionId: getSession().sessionId,
			v: 2,
		});
		expectRisingSeq(events.map((event) => event.seq), 3);
		expect(linesAtRequest).toHaveLength(3);
	});

	it("writes no details key when details is not given", async () => {
		await begin({ projectRoot: project, details: {} });

		const outcome = await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "contract" });

		expect(outcome.logged).toBe("written");
		const lines = await readLines();
		expect(Object.keys(JSON.parse(lines[2]) as object)).not.toContain("details");
	});

	it("writes details exactly as given when it is empty", async () => {
		await begin({ projectRoot: project, details: {} });

		await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "system-root", details: "" });

		const lines = await readLines();
		expect(JSON.parse(lines[2])).toMatchObject({ kind: "folder_allowed", details: "" });
	});

	it.each(["system-root", "system-component", "contract", "user-request"] as const)(
		"writes the reason %s",
		async (reason) => {
			await begin({ projectRoot: project, details: {} });

			const outcome = await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason });

			expect(outcome.logged).toBe("written");
			const lines = await readLines();
			expect(JSON.parse(lines[2])).toMatchObject({ kind: "folder_allowed", reason });
		},
	);

	it("reports delivered false when no observer runs", async () => {
		await begin({ projectRoot: project, details: {} });

		const outcome = await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "contract" });

		expect(outcome).toEqual({ logged: "written", delivered: false });
	});

	it("reports write-failed without throwing when the append fails", async () => {
		await begin({ projectRoot: project, details: {} });
		const paths = resolve({ projectRoot: project });
		await rm(paths.eventsFolder, { recursive: true, force: true });
		await writeFile(paths.eventsFolder, "not a folder");

		const outcome = await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "contract" });

		expect(outcome).toEqual({ logged: "write-failed", delivered: false });
	});

	it.each([
		["an empty label", "/shared/docs", ""],
		["an over-long folder", "x".repeat(1025), "Docs"],
	])("is invalid for %s and writes nothing", async (_label, folder, label) => {
		await begin({ projectRoot: project, details: {} });

		const outcome = await allow({ projectRoot: project, folder, label, reason: "contract" });

		expect(outcome).toEqual({ logged: "invalid", delivered: false });
		expect(await readLines()).toHaveLength(2);
	});

	it("keeps whole lines in seq order when allows and reports are recorded concurrently", async () => {
		await begin({ projectRoot: project, details: {} });

		await Promise.all([
			record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } }),
			allow({ projectRoot: project, folder: "/a", label: "A", reason: "contract" }),
			record({ projectRoot: project, input: { kind: "release", version: "1.0.1" } }),
			allow({ projectRoot: project, folder: "/b", label: "B", reason: "system-root" }),
		]);

		const events = (await readLines()).map((line) => JSON.parse(line) as ObserverEvent);
		expectRisingSeq(events.map((event) => event.seq), 6);
		expect(events.filter((event) => event.kind === "folder_allowed")).toHaveLength(2);
	});

	it("still records when the session's log reads closed, and does not reopen it", async () => {
		await begin({ projectRoot: project, details: {} });
		const { projectKey } = resolve({ projectRoot: project });
		const logId = getSession().sessionId;
		await appendStatus({
			projectKey,
			logId,
			line: build({ logId, pid: 1, now: Date.now(), fields: { kind: "closed", how: "end_hook" } }),
		});

		const outcome = await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "contract" });

		expect(outcome.logged).toBe("written");
		expect((await readLines()).map((line) => (JSON.parse(line) as ObserverEvent).kind)).toEqual([
			"started",
			"orchestration_began",
			"closed",
			"folder_allowed",
		]);
	});

	it("records in a process that never began when the log already holds an orchestration_began", async () => {
		const { projectKey } = resolve({ projectRoot: project });
		const logId = getSession().sessionId;
		await createLog({
			projectKey,
			logId,
			line: build({ logId, pid: 1, now: Date.now() - 1000, fields: { kind: "started", by: "hook" } }),
		});
		const file = resolveEventLog({ projectRoot: project, sessionId: logId });
		const began = { v: 2, ts: new Date().toISOString(), sessionId: logId, seq: 2, pid: 1, kind: "orchestration_began" };
		await writeFile(file, (await readFile(file, "utf-8")) + JSON.stringify(began) + "\n");
		expect(getSession().beganRecorded).toBe(false);

		const outcome = await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "contract" });

		expect(outcome.logged).toBe("written");
		expect(getSession().beganRecorded).toBe(true);
	});

	it("writes a line the stored schema parses and read returns among the session's events in seq order", async () => {
		await begin({ projectRoot: project, details: {} });

		await allow({ projectRoot: project, folder: "/shared/docs", label: "Docs", reason: "contract", details: "why" });

		const lines = await readLines();
		expect(schema.safeParse(JSON.parse(lines[2])).success).toBe(true);
		const { projectKey } = resolve({ projectRoot: project });
		const [log] = await read({ projectKey });
		const session = log.sessions.find((entry) => entry.sessionId === getSession().sessionId);
		expect(session?.events.map((event) => event.kind)).toEqual(["started", "orchestration_began", "folder_allowed"]);
		expectRisingSeq(session!.events.map((event) => event.seq), 3);
	});
});

/** Checks `count` seqs that rise strictly: the server stamps from the clock, so only the order is fixed (brief commitment 30). */
function expectRisingSeq(seqs: number[], count: number): void {
	expect(seqs).toHaveLength(count);
	for (let i = 1; i < seqs.length; i += 1) expect(seqs[i]).toBeGreaterThan(seqs[i - 1]);
}
