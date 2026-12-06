import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolveStatusIndex from "@/util/runtimePaths/resolveStatusIndex/index.js";
import readIndex from "../readIndex/index.js";
import writeIndex from "../writeIndex/index.js";
import updateEntry from "./index.js";

const KEY = "alpha-3f9a2c";

let appData: string;

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-status-index-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("status index operations", () => {
	it("round-trips an index through writeIndex and readIndex, leaving no temp file", async () => {
		const index = { v: 1 as const, logs: { a: { status: "closed" as const, closedHow: "end_hook" as const, size: 10 } } };

		expect(await writeIndex({ projectKey: KEY, index })).toBe(true);

		expect(await readIndex({ projectKey: KEY })).toEqual(index);
		const names = await readdir(path.dirname(resolveStatusIndex({ projectKey: KEY })));
		expect(names).toEqual(["status-index.json"]);
	});

	it("reads null for a missing index", async () => {
		expect(await readIndex({ projectKey: KEY })).toBeNull();
	});

	it("reads null for garbage, for an unknown version and for a bad project key", async () => {
		const file = resolveStatusIndex({ projectKey: KEY });
		await mkdir(path.dirname(file), { recursive: true });

		await writeFile(file, "{ not json", "utf-8");
		expect(await readIndex({ projectKey: KEY })).toBeNull();

		await writeFile(file, JSON.stringify({ v: 9, logs: {} }), "utf-8");
		expect(await readIndex({ projectKey: KEY })).toBeNull();

		expect(await readIndex({ projectKey: "../nope" })).toBeNull();
	});

	it("returns false from writeIndex for a bad project key, without throwing", async () => {
		expect(await writeIndex({ projectKey: "../nope", index: { v: 1, logs: {} } })).toBe(false);
	});

	it("starts from an empty index when none exists, sets entries and deletes one with null", async () => {
		expect(await updateEntry({ projectKey: KEY, logId: "a", entry: { status: "open", size: 5 } })).toBe(true);
		expect(await updateEntry({ projectKey: KEY, logId: "b", entry: { status: "closed", closedHow: "other_session", size: 9 } })).toBe(true);
		expect((await readIndex({ projectKey: KEY }))?.logs).toEqual({
			a: { status: "open", size: 5 },
			b: { status: "closed", closedHow: "other_session", size: 9 },
		});

		expect(await updateEntry({ projectKey: KEY, logId: "a", entry: null })).toBe(true);

		expect((await readIndex({ projectKey: KEY }))?.logs).toEqual({
			b: { status: "closed", closedHow: "other_session", size: 9 },
		});
	});

	it("rebuilds from empty over a garbage index", async () => {
		const file = resolveStatusIndex({ projectKey: KEY });
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(file, "garbage", "utf-8");

		expect(await updateEntry({ projectKey: KEY, logId: "a", entry: { status: "open", size: 1 } })).toBe(true);

		expect(await readIndex({ projectKey: KEY })).toEqual({ v: 1, logs: { a: { status: "open", size: 1 } } });
	});
});
