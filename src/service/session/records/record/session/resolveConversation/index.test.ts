import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";

type Modules = {
	bindConversation: typeof import("@/service/session/records/record/session/bindConversation/index.js").default;
	resolveConversation: typeof import("@/service/session/records/record/session/resolveConversation/index.js").default;
	getSession: typeof import("@/service/session/records/record/session/index.js").default;
};

let m: Modules;
let appData: string;
let project: string;
let projectKey: string;

async function putPresence(claudeSessionId: string, fields: Record<string, unknown> = {}): Promise<void> {
	const file = resolvePresenceFile({ projectKey, claudeSessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(
		file,
		JSON.stringify({
			v: 1,
			claudeSessionId,
			state: "working",
			at: "2026-12-06T10:00:00.000Z",
			hookEvent: "SessionStart",
			...fields,
		}),
		"utf-8",
	);
}

const bind = (ancestorPids: Promise<number[]>, claudeSessionId: string | null = null) =>
	m.bindConversation({ projectRoot: project, ancestorPids, claudeSessionId });

beforeEach(async () => {
	vi.resetModules();
	m = {
		bindConversation: (await import("@/service/session/records/record/session/bindConversation/index.js")).default,
		resolveConversation: (await import("@/service/session/records/record/session/resolveConversation/index.js")).default,
		getSession: (await import("@/service/session/records/record/session/index.js")).default,
	};
	appData = await mkdtemp(path.join(tmpdir(), "aide-resolve-conv-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-resolve-conv-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot: project }).projectKey;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await Promise.all([appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("resolveConversation", () => {
	it("with no bind returns the per-process session getSession gives", async () => {
		const session = await m.resolveConversation();

		expect(session).toBe(m.getSession());
		expect(session.claudeSessionId).toBeNull();
		expect(session.sessionId).toMatch(/^\d{8}T\d{9}Z-[0-9a-f]{6}$/);
	});

	it("finds the conversation of the second ancestor over the fourth", async () => {
		await putPresence("claude-near", { claudePid: 200 });
		await putPresence("claude-far", { claudePid: 400 });
		bind(Promise.resolve([100, 200, 300, 400]), "env-id");

		const session = await m.resolveConversation();

		expect(session.sessionId).toBe("claude-near");
		expect(session.claudeSessionId).toBe("claude-near");
	});

	it("takes the newer presence when two share the pid", async () => {
		await putPresence("older", { claudePid: 200, at: "2026-12-06T10:00:00.000Z" });
		await putPresence("newer", { claudePid: 200, at: "2026-12-06T10:05:00.000Z" });
		bind(Promise.resolve([200]));

		expect((await m.resolveConversation()).sessionId).toBe("newer");
	});

	it("uses the legacy observer log a matched presence is linked to", async () => {
		await putPresence("claude-1", { claudePid: 200, sessionId: "20261125T100000000Z-abc123" });
		bind(Promise.resolve([200]));

		const session = await m.resolveConversation();

		expect(session.sessionId).toBe("20261125T100000000Z-abc123");
		expect(session.claudeSessionId).toBe("claude-1");
	});

	it("falls back to the env id's log when no presence matches", async () => {
		await putPresence("env-id", { claudePid: 999 });
		bind(Promise.resolve([200]), "env-id");

		const session = await m.resolveConversation();

		expect(session.sessionId).toBe("env-id");
		expect(session.claudeSessionId).toBe("env-id");
	});

	it("falls back to the env id's link when its presence is linked", async () => {
		await putPresence("env-id", { sessionId: "20261125T100000000Z-abc123" });
		bind(Promise.resolve([]), "env-id");

		expect((await m.resolveConversation()).sessionId).toBe("20261125T100000000Z-abc123");
	});

	it("falls back to a timestamp id with neither a match nor an env id", async () => {
		bind(Promise.resolve([200]), null);

		const session = await m.resolveConversation();

		expect(session.sessionId).toMatch(/^\d{8}T\d{9}Z-[0-9a-f]{6}$/);
		expect(session.claudeSessionId).toBeNull();
	});

	it("ignores an unsafe env id", async () => {
		bind(Promise.resolve([]), "../escape");

		expect((await m.resolveConversation()).claudeSessionId).toBeNull();
	});

	it("uses the env fallback when the ancestor promise rejects", async () => {
		bind(Promise.reject(new Error("no process table")), "env-id");

		expect((await m.resolveConversation()).sessionId).toBe("env-id");
	});

	it("uses the env fallback when the ancestor list is empty", async () => {
		await putPresence("other", { claudePid: 200 });
		bind(Promise.resolve([]), "env-id");

		expect((await m.resolveConversation()).sessionId).toBe("env-id");
	});

	it("returns the first session on a second resolve, and getSession returns it too", async () => {
		await putPresence("claude-1", { claudePid: 200 });
		bind(Promise.resolve([200]));

		const first = await m.resolveConversation();
		await putPresence("claude-2", { claudePid: 200, at: "2026-12-06T11:00:00.000Z" });
		const second = await m.resolveConversation();

		expect(second).toBe(first);
		expect(m.getSession()).toBe(first);
	});

	it("creates one session for concurrent first resolves", async () => {
		await putPresence("claude-1", { claudePid: 200 });
		bind(Promise.resolve([200]));

		const sessions = await Promise.all([m.resolveConversation(), m.resolveConversation(), m.resolveConversation()]);

		expect(sessions[1]).toBe(sessions[0]);
		expect(sessions[2]).toBe(sessions[0]);
	});

	it("ignores a second bind", async () => {
		await putPresence("first", { claudePid: 200 });
		await putPresence("second", { claudePid: 300 });
		bind(Promise.resolve([200]));
		bind(Promise.resolve([300]));

		expect((await m.resolveConversation()).sessionId).toBe("first");
	});

	it("reads nothing at bind time", async () => {
		let settled = false;
		const pids = new Promise<number[]>((done) => setTimeout(() => done([200]), 20)).then((value) => {
			settled = true;
			return value;
		});

		bind(pids);

		expect(settled).toBe(false);
		await m.resolveConversation();
		expect(settled).toBe(true);
	});

	it("never rejects when the project root cannot be resolved: the env id names its own log", async () => {
		m.bindConversation({ projectRoot: path.join(appData, "aidemd", "inside"), ancestorPids: Promise.resolve([]), claudeSessionId: "env-id" });

		const session = await m.resolveConversation();

		expect(session.sessionId).toBe("env-id");
		expect(session.claudeSessionId).toBe("env-id");
	});
});
