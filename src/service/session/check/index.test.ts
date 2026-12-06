import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import appendStatus from "@/service/session/records/shared/appendStatus/index.js";
import createLog from "@/service/session/records/shared/createLog/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import type { CallerRef, CheckVerdict, SessionRef } from "@/service/session/types/index.js";

type Check = typeof import("./index.js").default;

type Session = { check: Check; caller: CallerRef };

let appData: string;
let project: string;
let projectKey: string;

/** Loads a fresh copy of the modules, so it holds its own process session: the caller of one conversation. */
async function loadSession(): Promise<Session> {
	vi.resetModules();
	const { default: check } = await import("./index.js");
	const { default: getSession } = await import("@/service/session/records/record/session/index.js");
	return { check, caller: { logId: getSession().sessionId, claudeSessionId: null } };
}

/** Another session's log, opened by a `started` line. */
async function openLog(logId: string): Promise<void> {
	const line = build({ logId, pid: 1, now: Date.now() - 1000, fields: { kind: "started", by: "hook" } });
	expect(await createLog({ projectKey, logId, line })).toBe("created");
}

/** Closes another session's log with a `closed` line, the way the close tool does. */
async function closeLog(logId: string): Promise<void> {
	const line = build({ logId, pid: 1, now: Date.now(), fields: { kind: "closed", how: "other_session", bySessionId: "someone" } });
	expect(await appendStatus({ projectKey, logId, line })).toBe(true);
}

/** The hold lines of one log, oldest first. */
async function readHolds(logId: string): Promise<{ kind: string; holders: SessionRef[] }[]> {
	let content: string;
	try {
		content = await readFile(resolveSessionLog({ projectKey, sessionId: logId }), "utf-8");
	} catch {
		return [];
	}
	return content
		.split("\n")
		.filter((text) => text !== "")
		.map((text) => JSON.parse(text) as { kind: string; holders: SessionRef[] })
		.filter(({ kind }) => kind === "halted" || kind === "halt_cleared")
		.map(({ kind, holders }) => ({ kind, holders }));
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-check-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-check-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot: project }).projectKey;
});

afterEach(async () => {
	expect(await readdir(project)).toEqual([]);
	vi.unstubAllEnvs();
	await Promise.all([appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("check", () => {
	it("answers clean and appends nothing when the caller is alone in the project", async () => {
		const { check, caller } = await loadSession();

		expect(await check({ projectRoot: project, caller })).toEqual({ verdict: "clean" });
		expect(await readHolds(caller.logId)).toEqual([]);
	});

	it("halts naming another open log, records one halted, and records nothing on the second check", async () => {
		const { check, caller } = await loadSession();
		await openLog("other-log");

		const first = await check({ projectRoot: project, caller });
		expect(first.verdict).toBe("halt");
		if (first.verdict !== "halt") return;
		expect(first.holders.map(({ ref }) => ref)).toEqual([{ sessionId: "other-log" }]);
		expect(await readHolds(caller.logId)).toEqual([{ kind: "halted", holders: [{ sessionId: "other-log" }] }]);

		const second = await check({ projectRoot: project, caller });
		expect(second.verdict).toBe("halt");
		expect(await readHolds(caller.logId)).toHaveLength(1);
	});

	it("answers clean once the other closes, and records halt_cleared naming the same holder", async () => {
		const { check, caller } = await loadSession();
		await openLog("other-log");
		await check({ projectRoot: project, caller });

		await closeLog("other-log");

		expect(await check({ projectRoot: project, caller })).toEqual({ verdict: "clean" });
		expect(await readHolds(caller.logId)).toEqual([
			{ kind: "halted", holders: [{ sessionId: "other-log" }] },
			{ kind: "halt_cleared", holders: [{ sessionId: "other-log" }] },
		]);
		expect(await check({ projectRoot: project, caller })).toEqual({ verdict: "clean" });
		expect(await readHolds(caller.logId)).toHaveLength(2);
	});

	it("records, in each of two open sessions, its own halted naming the other", async () => {
		const a = await loadSession();
		await openLog(a.caller.logId);
		const b = await loadSession();

		const verdictB = await b.check({ projectRoot: project, caller: b.caller });
		expect(verdictB.verdict).toBe("halt");
		const verdictA = await a.check({ projectRoot: project, caller: a.caller });
		expect(verdictA.verdict).toBe("halt");

		expect(b.caller.logId).not.toBe(a.caller.logId);
		expect(await readHolds(b.caller.logId)).toEqual([{ kind: "halted", holders: [{ sessionId: a.caller.logId }] }]);
		expect(await readHolds(a.caller.logId)).toEqual([{ kind: "halted", holders: [{ sessionId: b.caller.logId }] }]);

		await b.check({ projectRoot: project, caller: b.caller });
		await a.check({ projectRoot: project, caller: a.caller });
		expect(await readHolds(a.caller.logId)).toHaveLength(1);
		expect(await readHolds(b.caller.logId)).toHaveLength(1);
	});

	it("records halt_cleared for the old holder then halted for the new one when the holder set changes", async () => {
		const { check, caller } = await loadSession();
		await openLog("holder-b");
		await check({ projectRoot: project, caller });

		await closeLog("holder-b");
		await openLog("holder-c");
		const verdict = await check({ projectRoot: project, caller });

		expect(verdict.verdict).toBe("halt");
		expect(await readHolds(caller.logId)).toEqual([
			{ kind: "halted", holders: [{ sessionId: "holder-b" }] },
			{ kind: "halt_cleared", holders: [{ sessionId: "holder-b" }] },
			{ kind: "halted", holders: [{ sessionId: "holder-c" }] },
		]);
	});

	it("halts on a legacy log with no status line, and a leftover ended mark does not make it closed", async () => {
		const { check, caller } = await loadSession();
		const file = resolveSessionLog({ projectKey, sessionId: "legacy-log" });
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(
			file,
			`${JSON.stringify({ v: 2, ts: new Date().toISOString(), sessionId: "legacy-log", seq: 1, pid: 1, kind: "prompt", text: "hi" })}\n`,
			"utf-8",
		);
		const mark = path.join(appData, "aidemd", projectKey, "ended", "legacy-log.json");
		await mkdir(path.dirname(mark), { recursive: true });
		await writeFile(mark, JSON.stringify({ endedAt: new Date().toISOString() }), "utf-8");

		const verdict = await check({ projectRoot: project, caller });

		expect(verdict.verdict).toBe("halt");
		expect(await readHolds(caller.logId)).toEqual([{ kind: "halted", holders: [{ sessionId: "legacy-log" }] }]);
	});

	it("never halts on the caller's earlier process log of the same conversation, which presence links to it", async () => {
		const { check, caller: process } = await loadSession();
		const caller: CallerRef = { logId: process.logId, claudeSessionId: "claude-me" };
		await openLog("earlier-log");
		const file = resolvePresenceFile({ projectKey, claudeSessionId: "claude-me" });
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(
			file,
			JSON.stringify({
				v: 1,
				claudeSessionId: "claude-me",
				sessionId: caller.logId,
				earlierSessionIds: ["earlier-log"],
				state: "working",
				at: new Date().toISOString(),
				hookEvent: "UserPromptSubmit",
			}),
		);

		expect(await check({ projectRoot: project, caller })).toEqual({ verdict: "clean" });
		expect(await readHolds(caller.logId)).toEqual([]);
	});

	it("answers an error verdict naming the cause, and appends nothing, when the events folder cannot be read", async () => {
		const { check, caller } = await loadSession();
		const events = path.dirname(resolveSessionLog({ projectKey, sessionId: "probe" }));
		await mkdir(path.dirname(events), { recursive: true });
		await writeFile(events, "not a folder");

		const verdict = await check({ projectRoot: project, caller });

		expect(verdict.verdict).toBe("error");
		if (verdict.verdict !== "error") return;
		expect(verdict.cause).toMatch(/^RECORDS_UNREADABLE: /);
		expect((await stat(events)).isFile()).toBe(true);
	});

	it("answers the same verdict with and without an observer.json record", async () => {
		const { check, caller } = await loadSession();
		await openLog("other-log");

		const without = await check({ projectRoot: project, caller });

		const { observerFile } = resolveRoot();
		await mkdir(path.dirname(observerFile), { recursive: true });
		await writeFile(
			observerFile,
			JSON.stringify({ address: "http://127.0.0.1:1", token: "token", pid: 1, version: "0.0.0", port: 1 }),
			"utf-8",
		);
		const withRecord = await check({ projectRoot: project, caller });

		const names = (verdict: CheckVerdict) => (verdict.verdict === "halt" ? verdict.holders.map(({ ref }) => ref) : verdict);
		expect(names(withRecord)).toEqual(names(without));
		expect(withRecord.verdict).toBe("halt");
	});
});
