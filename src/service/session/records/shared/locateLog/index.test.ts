import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import locateLog from "./index.js";

const KEY = "alpha-3f9a2c";

let appData: string;

async function put(file: string): Promise<void> {
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, '{"x":1}\n', "utf-8");
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-locate-log-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("locateLog", () => {
	it("reports missing when neither folder holds the log", async () => {
		expect(await locateLog({ projectKey: KEY, logId: "a" })).toBe("missing");
	});

	it("reports live when the events folder holds it", async () => {
		await put(resolveSessionLog({ projectKey: KEY, sessionId: "a" }));

		expect(await locateLog({ projectKey: KEY, logId: "a" })).toBe("live");
	});

	it("reports archived without moving it when restore is not asked", async () => {
		const archived = resolveArchivedLog({ projectKey: KEY, sessionId: "a" });
		await put(archived);

		expect(await locateLog({ projectKey: KEY, logId: "a" })).toBe("archived");
		await expect(stat(archived)).resolves.toBeDefined();
	});

	it("moves an archived log back into events and reports live when restore is asked", async () => {
		const archived = resolveArchivedLog({ projectKey: KEY, sessionId: "a" });
		await put(archived);

		expect(await locateLog({ projectKey: KEY, logId: "a", restore: true })).toBe("live");

		await expect(stat(resolveSessionLog({ projectKey: KEY, sessionId: "a" }))).resolves.toBeDefined();
		await expect(stat(archived)).rejects.toThrow();
	});

	it("prefers the live log when both exist, and never restores over it", async () => {
		await put(resolveSessionLog({ projectKey: KEY, sessionId: "a" }));
		await put(resolveArchivedLog({ projectKey: KEY, sessionId: "a" }));

		expect(await locateLog({ projectKey: KEY, logId: "a", restore: true })).toBe("live");
		await expect(stat(resolveArchivedLog({ projectKey: KEY, sessionId: "a" }))).resolves.toBeDefined();
	});

	it("reports missing for an unsafe id or key, without throwing", async () => {
		expect(await locateLog({ projectKey: KEY, logId: "../x" })).toBe("missing");
		expect(await locateLog({ projectKey: "../x", logId: "a" })).toBe("missing");
	});
});
