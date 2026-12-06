import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import readIndex from "@/service/session/records/shared/statusIndex/readIndex/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import appendStatus from "./index.js";

const KEY = "alpha-3f9a2c";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-append-status-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	await createLog({
		projectKey: KEY,
		logId: "conv",
		line: build({ logId: "conv", pid: 100, now: NOW, fields: { kind: "started", by: "hook" } }),
	});
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

const closedLine = () => build({ logId: "conv", pid: 100, now: NOW + 1000, fields: { kind: "closed", how: "end_hook" } });
const reopenedLine = () => build({ logId: "conv", pid: 100, now: NOW + 2000, fields: { kind: "reopened", by: "prompt" } });

describe("appendStatus", () => {
	it("appends one line, then the index entry carries the new status and the new size", async () => {
		const line = closedLine();

		expect(await appendStatus({ projectKey: KEY, logId: "conv", line })).toBe(true);

		const file = resolveSessionLog({ projectKey: KEY, sessionId: "conv" });
		const lines = (await readFile(file, "utf-8")).trim().split("\n");
		expect(lines).toHaveLength(2);
		expect(JSON.parse(lines[1])).toEqual(line);
		expect((await readIndex({ projectKey: KEY }))?.logs.conv).toEqual({
			status: "closed",
			closedHow: "end_hook",
			size: (await stat(file)).size,
		});
	});

	it("flips the entry back to open on a reopened line", async () => {
		await appendStatus({ projectKey: KEY, logId: "conv", line: closedLine() });

		await appendStatus({ projectKey: KEY, logId: "conv", line: reopenedLine() });

		expect((await readIndex({ projectKey: KEY }))?.logs.conv?.status).toBe("open");
	});

	it("appends a note line without touching the index", async () => {
		const before = await readIndex({ projectKey: KEY });
		const note = build({ logId: "conv", pid: 100, now: NOW + 500, fields: { kind: "compacted" } });

		expect(await appendStatus({ projectKey: KEY, logId: "conv", line: note })).toBe(true);

		expect(await readIndex({ projectKey: KEY })).toEqual(before);
		const lines = (await readFile(resolveSessionLog({ projectKey: KEY, sessionId: "conv" }), "utf-8")).trim().split("\n");
		expect(lines).toHaveLength(2);
	});

	it("returns false for an unsafe log id without throwing", async () => {
		expect(await appendStatus({ projectKey: KEY, logId: "../x", line: closedLine() })).toBe(false);
	});

	it("never writes the index before the log: a write that fails leaves the index alone", async () => {
		const before = await readIndex({ projectKey: KEY });

		expect(await appendStatus({ projectKey: "../bad", logId: "conv", line: closedLine() })).toBe(false);

		expect(await readIndex({ projectKey: KEY })).toEqual(before);
	});
});
