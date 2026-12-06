import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { appendFile, mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import type { StatusFields } from "@/service/session/records/shared/statusLine/index.js";
import readIndex from "@/service/session/records/shared/statusIndex/readIndex/index.js";
import writeIndex from "@/service/session/records/shared/statusIndex/writeIndex/index.js";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import resolveStatusIndex from "@/util/runtimePaths/resolveStatusIndex/index.js";
import readStatus from "./index.js";
import scanNewestStatus from "./scanNewestStatus/index.js";

const KEY = "alpha-3f9a2c";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;
let tick = 0;

function line(fields: StatusFields): string {
	tick += 1;
	return JSON.stringify(build({ logId: "conv", pid: 100, now: NOW + tick * 1000, fields }));
}

function report(): string {
	tick += 1;
	return JSON.stringify({ v: 2, ts: new Date(NOW + tick * 1000).toISOString(), sessionId: "conv", seq: tick, pid: 100, kind: "prompt", text: "hi" });
}

async function writeLog(lines: string[], logId = "conv"): Promise<string> {
	const file = resolveSessionLog({ projectKey: KEY, sessionId: logId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, lines.map((entry) => `${entry}\n`).join(""), "utf-8");
	return file;
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-read-status-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	tick = 0;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("readStatus", () => {
	it("reads missing for a log that is in neither folder", async () => {
		expect(await readStatus({ projectKey: KEY, logId: "conv" })).toEqual({ state: "missing", size: 0 });
	});

	it("reads open for a started log and caches the entry with the file's size", async () => {
		const file = await writeLog([line({ kind: "started", by: "hook" })]);

		const read = await readStatus({ projectKey: KEY, logId: "conv" });

		expect(read).toEqual({ state: "open", size: (await stat(file)).size });
		expect((await readIndex({ projectKey: KEY }))?.logs.conv).toEqual({ status: "open", size: read.size });
	});

	it("reads closed with its closedHow when the newest status line is closed", async () => {
		await writeLog([line({ kind: "started", by: "hook" }), report(), line({ kind: "closed", how: "end_hook" })]);

		const read = await readStatus({ projectKey: KEY, logId: "conv" });

		expect(read).toMatchObject({ state: "closed", closedHow: "end_hook" });
	});

	it("skips reports after a closed line: closed, a report, still closed", async () => {
		await writeLog([line({ kind: "started", by: "hook" }), line({ kind: "closed", how: "other_session", bySessionId: "z" }), report()]);

		expect(await readStatus({ projectKey: KEY, logId: "conv" })).toMatchObject({ state: "closed", closedHow: "other_session" });
	});

	it("reads open after closed, a report, then reopened", async () => {
		await writeLog([
			line({ kind: "started", by: "hook" }),
			line({ kind: "closed", how: "end_hook" }),
			report(),
			line({ kind: "reopened", by: "report" }),
		]);

		expect((await readStatus({ projectKey: KEY, logId: "conv" })).state).toBe("open");
	});

	it("reads open for a log with only reports and for an empty log", async () => {
		await writeLog([report(), report()]);
		expect((await readStatus({ projectKey: KEY, logId: "conv" })).state).toBe("open");

		await writeLog([], "empty");
		expect((await readStatus({ projectKey: KEY, logId: "empty" })).state).toBe("open");
	});

	it("skips a cut-off last line and reads the status line before it", async () => {
		const file = await writeLog([line({ kind: "started", by: "hook" }), line({ kind: "closed", how: "end_hook" })]);
		await appendFile(file, '{"v":2,"ts":"2026-12-06T10:00:00.000Z","sessionId":"conv","seq":9,"pid":1,"kind":"reop', "utf-8");

		expect(await readStatus({ projectKey: KEY, logId: "conv" })).toMatchObject({ state: "closed" });
	});

	it("skips an old session_started line and an old-format closed line", async () => {
		await writeLog([
			JSON.stringify({ v: 2, ts: "2026-12-06T10:00:00.000Z", sessionId: "conv", seq: 1, pid: 1, kind: "session_started" }),
			JSON.stringify({ v: 2, ts: "2026-12-06T10:00:01.000Z", sessionId: "conv", seq: 2, pid: 1, kind: "closed", how: "user" }),
		]);

		expect((await readStatus({ projectKey: KEY, logId: "conv" })).state).toBe("open");
	});

	it("trusts an entry whose size equals the log's size, without reading the log", async () => {
		const file = await writeLog([line({ kind: "started", by: "hook" })]);
		const { size } = await stat(file);
		// The entry says closed although the log says open: a matching stamp is trusted.
		await writeIndex({ projectKey: KEY, index: { v: 1, logs: { conv: { status: "closed", closedHow: "end_hook", size } } } });

		expect(await readStatus({ projectKey: KEY, logId: "conv" })).toEqual({ state: "closed", closedHow: "end_hook", size });
	});

	it("scans once and refreshes the entry when the stamp is stale", async () => {
		const file = await writeLog([line({ kind: "started", by: "hook" })]);
		await readStatus({ projectKey: KEY, logId: "conv" });
		await appendFile(file, `${line({ kind: "closed", how: "end_hook" })}\n`, "utf-8");

		const read = await readStatus({ projectKey: KEY, logId: "conv" });

		expect(read).toMatchObject({ state: "closed", closedHow: "end_hook" });
		expect((await readIndex({ projectKey: KEY }))?.logs.conv).toEqual({ status: "closed", closedHow: "end_hook", size: (await stat(file)).size });
	});

	it("treats a garbage index as empty and rebuilds it on the read", async () => {
		await writeLog([line({ kind: "started", by: "hook" }), line({ kind: "closed", how: "end_hook" })]);
		const indexFile = resolveStatusIndex({ projectKey: KEY });
		await mkdir(path.dirname(indexFile), { recursive: true });
		await writeFile(indexFile, "}{ garbage", "utf-8");

		expect(await readStatus({ projectKey: KEY, logId: "conv" })).toMatchObject({ state: "closed" });

		expect((await readIndex({ projectKey: KEY }))?.logs.conv?.status).toBe("closed");
	});

	it("reads an archived log when no live one exists", async () => {
		const file = await writeLog([line({ kind: "started", by: "hook" }), line({ kind: "closed", how: "end_hook" })]);
		const archived = resolveArchivedLog({ projectKey: KEY, sessionId: "conv" });
		await mkdir(path.dirname(archived), { recursive: true });
		await rename(file, archived);

		expect(await readStatus({ projectKey: KEY, logId: "conv" })).toMatchObject({ state: "closed" });
	});

	it("reads missing for an unsafe id, without throwing", async () => {
		expect((await readStatus({ projectKey: KEY, logId: "../x" })).state).toBe("missing");
	});
});

describe("scanNewestStatus", () => {
	it("finds a closed line more than one 64 KiB chunk from the end, across a chunk boundary", async () => {
		const filler = Array.from({ length: 400 }, () => JSON.stringify({ kind: "prompt", text: "x".repeat(400) }));
		const file = await writeLog([line({ kind: "started", by: "hook" }), line({ kind: "closed", how: "end_hook" }), ...filler]);
		expect((await stat(file)).size).toBeGreaterThan(2 * 64 * 1024);

		expect(await scanNewestStatus({ path: file })).toMatchObject({ state: "closed", closedHow: "end_hook" });
	});

	it("finds a started line that sits only in the first chunk of a long log", async () => {
		const filler = Array.from({ length: 400 }, () => JSON.stringify({ kind: "prompt", text: "é".repeat(200) }));
		const file = await writeLog([line({ kind: "started", by: "hook" }), ...filler]);

		expect((await scanNewestStatus({ path: file })).state).toBe("open");
	});

	it("reads open and size 0 for a file that does not exist, without throwing", async () => {
		expect(await scanNewestStatus({ path: path.join(appData, "nope.jsonl") })).toEqual({ state: "open", size: 0 });
	});

	it("reads a last line with no trailing newline", async () => {
		const file = resolveSessionLog({ projectKey: KEY, sessionId: "conv" });
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(file, `${line({ kind: "started", by: "hook" })}\n${line({ kind: "closed", how: "end_hook" })}`, "utf-8");

		expect((await scanNewestStatus({ path: file })).state).toBe("closed");
	});
});
