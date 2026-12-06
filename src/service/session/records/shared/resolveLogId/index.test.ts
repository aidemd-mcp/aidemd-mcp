import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveLogId from "./index.js";

const KEY = "alpha-3f9a2c";
const CLAUDE = "c1f0a2b3-1111-4222-8333-444455556666";
const LEGACY_LOG = "20261125T100000000Z-abc123";

let appData: string;

async function put(content: string, claudeSessionId = CLAUDE): Promise<void> {
	const file = resolvePresenceFile({ projectKey: KEY, claudeSessionId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, content, "utf-8");
}

const presence = (overrides: Record<string, unknown> = {}) =>
	JSON.stringify({
		v: 1,
		claudeSessionId: CLAUDE,
		state: "working",
		at: "2026-12-06T10:00:00.000Z",
		hookEvent: "SessionStart",
		...overrides,
	});

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-resolve-log-id-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("resolveLogId", () => {
	it("returns the presence's link when it has one (a legacy observer log)", async () => {
		await put(presence({ sessionId: LEGACY_LOG }));
		expect(await resolveLogId({ projectKey: KEY, claudeSessionId: CLAUDE })).toBe(LEGACY_LOG);
	});

	it("returns the Claude id when the presence has no link", async () => {
		await put(presence());
		expect(await resolveLogId({ projectKey: KEY, claudeSessionId: CLAUDE })).toBe(CLAUDE);
	});

	it("returns the Claude id when there is no presence", async () => {
		expect(await resolveLogId({ projectKey: KEY, claudeSessionId: CLAUDE })).toBe(CLAUDE);
	});

	it("counts an unparseable or invalid presence as none", async () => {
		await put("{not json");
		expect(await resolveLogId({ projectKey: KEY, claudeSessionId: CLAUDE })).toBe(CLAUDE);
		await put(presence({ sessionId: "a/b" }));
		expect(await resolveLogId({ projectKey: KEY, claudeSessionId: CLAUDE })).toBe(CLAUDE);
	});

	it("ignores a presence file naming another Claude id", async () => {
		await put(presence({ claudeSessionId: "other-id", sessionId: LEGACY_LOG }));
		expect(await resolveLogId({ projectKey: KEY, claudeSessionId: CLAUDE })).toBe(CLAUDE);
	});

	it("never throws for a bad project key or Claude id", async () => {
		await expect(resolveLogId({ projectKey: "../x", claudeSessionId: CLAUDE })).resolves.toBe(CLAUDE);
		await expect(resolveLogId({ projectKey: KEY, claudeSessionId: "a/b" })).resolves.toBe("a/b");
	});
});
