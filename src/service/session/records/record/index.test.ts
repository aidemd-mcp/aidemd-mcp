import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, readdir, readFile, rename, rm, writeFile, mkdir } from "node:fs/promises";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, homedir: vi.fn(() => actual.homedir()) };
});
vi.mock("@/util/isProcessRunning/index.js", () => ({ default: vi.fn(() => true) }));

import { homedir } from "node:os";
import resolve from "@/util/runtimePaths/resolve/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import readStatus from "@/service/session/records/shared/readStatus/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveEventLog from "@/util/runtimePaths/resolveEventLog/index.js";
import { schema } from "@/service/session/records/shared/schema/index.js";
import type { ObserverEvent } from "@/service/session/records/shared/schema/index.js";

const mockHomedir = vi.mocked(homedir);

type Record = typeof import("./index.js").default;
type GetSession = typeof import("./session/index.js").default;

let record: Record;
let getSession: GetSession;
let home: string;
let appData: string;
let project: string;
let server: Server;
let received: string[];
let respond: (response: ServerResponse, body: string) => void;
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
	record = (await import("./index.js")).default;
	getSession = (await import("./session/index.js")).default;

	home = await mkdtemp(path.join(tmpdir(), "aide-record-home-"));
	appData = await mkdtemp(path.join(tmpdir(), "aide-record-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-record-project-"));
	vi.mocked((await import("node:os")).homedir).mockReturnValue(home);
	mockHomedir.mockReturnValue(home);
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));

	received = [];
	atRequest = async () => {};
	respond = (response) => response.writeHead(200).end("ok");
	server = createServer((request, response) => {
		const chunks: Buffer[] = [];
		request.on("data", (chunk: Buffer) => chunks.push(chunk));
		request.on("end", () => {
			const body = Buffer.concat(chunks).toString("utf-8");
			received.push(body);
			void atRequest(body).then(() => respond(response, body));
		});
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});

afterEach(async () => {
	// The project folder must never receive anything.
	expect(await readdir(project)).toEqual([]);
	server.closeAllConnections();
	await new Promise<void>((done) => server.close(() => done()));
	vi.unstubAllEnvs();
	await Promise.all([home, appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("record", () => {
	it("writes the event and reports delivered false when no observer runs", async () => {
		const outcome = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

		expect(outcome).toEqual({ logged: "written", delivered: false, sessionId: getSession().sessionId, reopened: false });
		expect(await readLines()).toHaveLength(1);
		expect(received).toEqual([]);
	});

	it("appends first, then notifies: the line is already on disk when the observer receives it", async () => {
		await writeObserverRecord();
		let linesAtRequest: string[] = [];
		atRequest = async () => {
			linesAtRequest = await readLines();
		};

		const outcome = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

		expect(outcome).toEqual({ logged: "written", delivered: true, sessionId: getSession().sessionId, reopened: false });
		expect(linesAtRequest).toHaveLength(1);
		expect(received).toEqual(linesAtRequest);
	});

	it("resolves within a second with delivered false when the observer is slow", async () => {
		await writeObserverRecord();
		respond = (response) => {
			setTimeout(() => response.writeHead(200).end("late"), 2000);
		};

		const started = Date.now();
		const outcome = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

		expect(outcome).toEqual({ logged: "written", delivered: false, sessionId: getSession().sessionId, reopened: false });
		expect(Date.now() - started).toBeLessThan(1000);
	});

	it("reports write-failed without throwing when the append fails, and still posts to a running observer", async () => {
		await writeObserverRecord();
		// A regular FILE named `events` makes the events folder impossible.
		const paths = resolve({ projectRoot: project });
		await mkdir(paths.folder, { recursive: true });
		await writeFile(paths.eventsFolder, "not a folder");

		const outcome = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

		expect(outcome.logged).toBe("write-failed");
		expect(outcome.delivered).toBe(true);
		expect(outcome.detail).toBeTruthy();
		expect(received).toHaveLength(1);
	});

	it.each([
		["an unknown kind", { kind: "nope" }],
		["a prompt without text", { kind: "prompt" }],
		["an input carrying seq", { kind: "release", version: "1.0.0", seq: 5 }],
	])("rejects %s without writing or posting", async (_label, input) => {
		await writeObserverRecord();

		const outcome = await record({ projectRoot: project, input });

		expect(outcome.logged).toBe("invalid");
		expect(outcome.delivered).toBe(false);
		expect(outcome.reopened).toBe(false);
		expect(outcome.detail).toBeTruthy();
		expect(received).toEqual([]);
		const paths = resolve({ projectRoot: project });
		await expect(readdir(paths.eventsFolder)).rejects.toThrow();
	});

	it("writes a task move with its status, and no column, to the log", async () => {
		const outcome = await record({
			projectRoot: project,
			input: { kind: "task", slug: "a-task", action: "move", status: "in-review" },
		});

		expect(outcome.logged).toBe("written");
		const [line] = await readLines();
		expect(JSON.parse(line!)).toMatchObject({ kind: "task", slug: "a-task", action: "move", status: "in-review" });
		expect(JSON.parse(line!)).not.toHaveProperty("column");
	});

	it("writes a begin that carries only a slug", async () => {
		const outcome = await record({ projectRoot: project, input: { kind: "task", slug: "a-task", action: "begin" } });

		expect(outcome.logged).toBe("written");
		expect(await readLines()).toHaveLength(1);
	});

	it.each([
		["a move without a status", { kind: "task", slug: "a-task", action: "move" }],
		["a begin with a status", { kind: "task", slug: "a-task", action: "begin", status: "done" }],
		["a task with a column", { kind: "task", slug: "a-task", action: "begin", column: "In Progress" }],
		["the old action picked", { kind: "task", slug: "a-task", action: "picked" }],
		["the old action moved", { kind: "task", slug: "a-task", action: "moved", column: "In Review" }],
	])("rejects %s as invalid without writing or posting", async (_label, input) => {
		await writeObserverRecord();

		const outcome = await record({ projectRoot: project, input });

		expect(outcome.logged).toBe("invalid");
		expect(outcome.detail).toBeTruthy();
		expect(received).toEqual([]);
		const paths = resolve({ projectRoot: project });
		await expect(readdir(paths.eventsFolder)).rejects.toThrow();
	});

	it.each([
		["a complete folder_moved", { kind: "folder_moved", from: "a", to: "b" }],
		["a malformed folder_moved", { kind: "folder_moved", from: "a" }],
		["a folder_moved with an unknown field", { kind: "folder_moved", from: "a", to: "b", extra: 1 }],
	])("refuses %s as move-refused without writing or posting", async (_label, input) => {
		await writeObserverRecord();

		const outcome = await record({ projectRoot: project, input });

		expect(outcome).toEqual({
			logged: "move-refused",
			delivered: false,
			sessionId: getSession().sessionId,
			reopened: false,
		});
		expect(received).toEqual([]);
		const paths = resolve({ projectRoot: project });
		await expect(readdir(paths.eventsFolder)).rejects.toThrow();
	});

	it.each([
		["a complete folder_allowed", { kind: "folder_allowed", path: "/x/y", label: "y", reason: "contract" }],
		["a malformed folder_allowed", { kind: "folder_allowed", path: "/x/y", reason: "contract" }],
		["a folder_allowed with an unknown field", { kind: "folder_allowed", path: "/x/y", label: "y", reason: "contract", extra: 1 }],
	])("refuses %s as allow-refused without writing or posting", async (_label, input) => {
		await writeObserverRecord();

		const outcome = await record({ projectRoot: project, input });

		expect(outcome).toEqual({
			logged: "allow-refused",
			delivered: false,
			sessionId: getSession().sessionId,
			reopened: false,
		});
		expect(received).toEqual([]);
		const paths = resolve({ projectRoot: project });
		await expect(readdir(paths.eventsFolder)).rejects.toThrow();
	});

	it("leaves no seq gap after a refused move", async () => {
		await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });
		await record({ projectRoot: project, input: { kind: "folder_moved", from: "a", to: "b" } });
		await record({ projectRoot: project, input: { kind: "release", version: "1.0.1" } });

		const events = (await readLines()).map((line) => JSON.parse(line) as ObserverEvent);
		expectRisingSeq(events.map((event) => event.seq), 2);
	});

	it("stamps every event with one session id, rising seq, the process pid, v 2 and an ISO ts", async () => {
		await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });
		await record({ projectRoot: project, input: { kind: "release", version: "1.0.1" } });
		await record({ projectRoot: project, input: { kind: "release", version: "1.0.2" } });

		const events = (await readLines()).map((line) => schema.parse(JSON.parse(line)));
		expect(new Set(events.map((event) => event.sessionId)).size).toBe(1);
		expect(events[0]!.sessionId).toMatch(/^\d{8}T\d{9}Z-[0-9a-f]{6}$/);
		expectRisingSeq(events.map((event) => event.seq), 3);
		for (const event of events) {
			expect(event.pid).toBe(process.pid);
			expect(event.v).toBe(2);
			expect(new Date(event.ts).toISOString()).toBe(event.ts);
		}
	});

	it("refuses orchestration_began as start-refused without writing or posting, and leaves no seq gap", async () => {
		await writeObserverRecord();
		await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });
		received = [];

		const refused = await record({ projectRoot: project, input: { kind: "orchestration_began", kanbanTag: "x" } });
		const next = await record({ projectRoot: project, input: { kind: "release", version: "1.0.1" } });

		expect(refused).toEqual({
			logged: "start-refused",
			delivered: false,
			reopened: false,
			sessionId: getSession().sessionId,
		});
		expect(next.logged).toBe("written");
		const events = (await readLines()).map((line) => JSON.parse(line) as ObserverEvent);
		expect(events.some((event) => event.kind === "orchestration_began")).toBe(false);
		expectRisingSeq(events.map((event) => event.seq), 2);
		expect(received).toHaveLength(1);
	});

	it.each(["started", "closed", "reopened", "halted", "cleared", "compacted"])(
		"refuses the stored-only kind %s as invalid",
		async (kind) => {
			const outcome = await record({ projectRoot: project, input: { kind } });

			expect(outcome.logged).toBe("invalid");
			expect(outcome.reopened).toBe(false);
		},
	);

	it("keeps 20 concurrent records whole and in seq order", async () => {
		await Promise.all(
			Array.from({ length: 20 }, (_, index) =>
				record({ projectRoot: project, input: { kind: "release", version: `1.0.${index}` } }),
			),
		);

		const lines = await readLines();
		expect(lines).toHaveLength(20);
		const events = lines.map((line) => JSON.parse(line) as ObserverEvent);
		expectRisingSeq(events.map((event) => event.seq), 20);
	});

	describe("after the session is closed", () => {
		/** Makes the session's log with a `started` line, then closes it, the way the hooks do. */
		async function closeSessionLog(): Promise<string> {
			const { projectKey } = resolve({ projectRoot: project });
			const logId = getSession().sessionId;
			const started = build({ logId, pid: 1, now: Date.now() - 5000, fields: { kind: "started", by: "hook" } });
			await createLog({ projectKey, logId, line: started });
			const closed = build({ logId, pid: 1, now: Date.now() - 4000, fields: { kind: "closed", how: "end_hook" } });
			await appendStatus({ projectKey, logId, line: closed });
			return projectKey;
		}

		it("appends reopened{report} before the event, says so, and the session reads open", async () => {
			await writeObserverRecord();
			const projectKey = await closeSessionLog();
			expect((await readStatus({ projectKey, logId: getSession().sessionId })).state).toBe("closed");

			const outcome = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

			expect(outcome).toEqual({
				logged: "written",
				delivered: true,
				reopened: true,
				sessionId: getSession().sessionId,
			});
			const events = (await readLines()).map((line) => JSON.parse(line) as ObserverEvent);
			expect(events.map((event) => event.kind)).toEqual(["started", "closed", "reopened", "release"]);
			expect(events[2]).toMatchObject({ kind: "reopened", by: "report" });
			expectRisingSeq(events.map((event) => event.seq), 4);
			expect((await readStatus({ projectKey, logId: getSession().sessionId })).state).toBe("open");
			expect(received).toHaveLength(1);
		});

		it("reopens once: the next report finds the session open", async () => {
			await closeSessionLog();
			await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

			const second = await record({ projectRoot: project, input: { kind: "release", version: "1.0.1" } });

			expect(second.reopened).toBe(false);
			const kinds = (await readLines()).map((line) => (JSON.parse(line) as ObserverEvent).kind);
			expect(kinds.filter((kind) => kind === "reopened")).toHaveLength(1);
		});

		it("restores an archived closed log and reopens it before appending", async () => {
			const projectKey = await closeSessionLog();
			const archived = resolveArchivedLog({ projectKey, sessionId: getSession().sessionId });
			await mkdir(path.dirname(archived), { recursive: true });
			await rename(resolveEventLog({ projectRoot: project, sessionId: getSession().sessionId }), archived);

			const outcome = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

			expect(outcome.reopened).toBe(true);
			expect((await readStatus({ projectKey, logId: getSession().sessionId })).state).toBe("open");
		});

		it("does not reopen for an invalid input", async () => {
			const projectKey = await closeSessionLog();

			const outcome = await record({ projectRoot: project, input: { kind: "nope" } });

			expect(outcome.logged).toBe("invalid");
			expect(outcome.reopened).toBe(false);
			expect((await readStatus({ projectKey, logId: getSession().sessionId })).state).toBe("closed");
		});

		it("does not reopen for a refused folder_allowed", async () => {
			const projectKey = await closeSessionLog();
			const logId = getSession().sessionId;
			const before = await readFile(resolveEventLog({ projectRoot: project, sessionId: logId }), "utf8");

			const outcome = await record({
				projectRoot: project,
				input: { kind: "folder_allowed", path: "/x/y", label: "y", reason: "contract" },
			});

			expect(outcome.logged).toBe("allow-refused");
			expect(outcome.reopened).toBe(false);
			expect(await readFile(resolveEventLog({ projectRoot: project, sessionId: logId }), "utf8")).toBe(before);
			expect((await readStatus({ projectKey, logId })).state).toBe("closed");
		});

		it("reports reopened false when the log never read closed", async () => {
			const outcome = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });

			expect(outcome.reopened).toBe(false);
		});
	});

	it("names the session id on every outcome", async () => {
		const written = await record({ projectRoot: project, input: { kind: "release", version: "1.0.0" } });
		const invalid = await record({ projectRoot: project, input: { kind: "nope" } });
		const refused = await record({ projectRoot: project, input: { kind: "orchestration_began" } });
		const moveRefused = await record({ projectRoot: project, input: { kind: "folder_moved", from: "a", to: "b" } });
		const failed = await record({ projectRoot: "relative/path", input: { kind: "release", version: "1.0.0" } });

		for (const outcome of [written, invalid, refused, moveRefused, failed]) {
			expect(outcome.sessionId).toBe(getSession().sessionId);
		}
	});

	it("resolves write-failed, never rejects, for a relative projectRoot", async () => {
		const outcome = await record({ projectRoot: "relative/path", input: { kind: "release", version: "1.0.0" } });

		expect(outcome.logged).toBe("write-failed");
		expect(outcome.delivered).toBe(false);
	});
});

/** Checks `count` seqs that rise strictly: the server stamps from the clock, so only the order is fixed (brief commitment 30). */
function expectRisingSeq(seqs: number[], count: number): void {
	expect(seqs).toHaveLength(count);
	for (let i = 1; i < seqs.length; i += 1) expect(seqs[i]).toBeGreaterThan(seqs[i - 1]);
}
