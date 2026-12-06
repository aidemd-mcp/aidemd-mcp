import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import findConversationByPid from "./index.js";

const KEY = "alpha-3f9a2c";

let appData: string;

async function put(claudeSessionId: string, fields: Record<string, unknown> = {}): Promise<void> {
	const file = resolvePresenceFile({ projectKey: KEY, claudeSessionId });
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

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-find-by-pid-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("findConversationByPid", () => {
	it("picks the nearest ancestor's conversation over a farther one", async () => {
		await put("outer", { claudePid: 400 });
		await put("inner", { claudePid: 200 });

		const found = await findConversationByPid({ projectKey: KEY, pids: [100, 200, 300, 400] });

		expect(found).toEqual({ claudeSessionId: "inner", logId: "inner" });
	});

	it("picks the newest presence when two share the pid", async () => {
		await put("older", { claudePid: 200, at: "2026-12-06T10:00:00.000Z" });
		await put("newer", { claudePid: 200, at: "2026-12-06T10:05:00.000Z" });

		const found = await findConversationByPid({ projectKey: KEY, pids: [200] });

		expect(found?.claudeSessionId).toBe("newer");
	});

	it("returns the linked log id when the presence is linked to a legacy log", async () => {
		await put("claude-1", { claudePid: 200, sessionId: "20261125T100000000Z-abc123" });

		const found = await findConversationByPid({ projectKey: KEY, pids: [200] });

		expect(found).toEqual({ claudeSessionId: "claude-1", logId: "20261125T100000000Z-abc123" });
	});

	it("honours exclude", async () => {
		await put("old-id", { claudePid: 200, at: "2026-12-06T10:00:00.000Z" });
		await put("new-id", { claudePid: 200, at: "2026-12-06T10:05:00.000Z" });

		const found = await findConversationByPid({ projectKey: KEY, pids: [200], exclude: "new-id" });

		expect(found?.claudeSessionId).toBe("old-id");
	});

	it("returns null when no presence matches, has no pid or pids is empty", async () => {
		await put("no-pid");
		await put("other", { claudePid: 999 });

		expect(await findConversationByPid({ projectKey: KEY, pids: [200] })).toBeNull();
		expect(await findConversationByPid({ projectKey: KEY, pids: [] })).toBeNull();
	});

	it("skips unparseable presence files and still finds the match", async () => {
		await put("good", { claudePid: 200 });
		const bad = resolvePresenceFile({ projectKey: KEY, claudeSessionId: "bad" });
		await writeFile(bad, "{not json", "utf-8");

		const found = await findConversationByPid({ projectKey: KEY, pids: [200] });

		expect(found?.claudeSessionId).toBe("good");
	});

	it("returns null when the presence folder is missing or the project key is bad", async () => {
		expect(await findConversationByPid({ projectKey: KEY, pids: [200] })).toBeNull();
		expect(await findConversationByPid({ projectKey: "../x", pids: [200] })).toBeNull();
	});
});
