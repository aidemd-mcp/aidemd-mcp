import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appendFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import createEventStore from "../../createEventStore/index.js";
import type { ObserverContext } from "../../types/index.js";
import ingestConversation from "./index.js";

const KEY = "alpha-3f9a2c";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;

function makeContext(): ObserverContext {
	const store = createEventStore();
	store.finishReplay([]);
	return { store } as unknown as ObserverContext;
}

function line({ logId, offset, fields }: { logId: string; offset: number; fields: Parameters<typeof build>[0]["fields"] }): string {
	return `${JSON.stringify(build({ logId, pid: 1, now: NOW + offset, fields }))}\n`;
}

async function writeLog({ logId, lines }: { logId: string; lines: string[] }): Promise<void> {
	const file = resolveSessionLog({ projectKey: KEY, sessionId: logId });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, lines.join(""), "utf-8");
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-ingest-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("ingestConversation", () => {
	it("adds a hook-written log's lines to the store, and a second call adds nothing", async () => {
		await writeLog({
			logId: "conv",
			lines: [
				line({ logId: "conv", offset: 0, fields: { kind: "started", by: "hook" } }),
				line({ logId: "conv", offset: 1000, fields: { kind: "closed", how: "end_hook" } }),
			],
		});
		const ctx = makeContext();

		expect(await ingestConversation({ ctx, projectKey: KEY, claudeSessionId: "conv" })).toBe(2);
		expect(ctx.store.sessions({ projectKey: KEY })[0]?.events.map((event) => event.kind)).toEqual(["started", "closed"]);
		expect(await ingestConversation({ ctx, projectKey: KEY, claudeSessionId: "conv" })).toBe(0);
	});

	it("adds only the lines the store does not hold yet", async () => {
		await writeLog({ logId: "conv", lines: [line({ logId: "conv", offset: 0, fields: { kind: "started", by: "hook" } })] });
		const ctx = makeContext();
		await ingestConversation({ ctx, projectKey: KEY, claudeSessionId: "conv" });
		await appendFile(
			resolveSessionLog({ projectKey: KEY, sessionId: "conv" }),
			line({ logId: "conv", offset: 1000, fields: { kind: "closed", how: "end_hook" } }),
			"utf-8",
		);

		expect(await ingestConversation({ ctx, projectKey: KEY, claudeSessionId: "conv" })).toBe(1);
	});

	it("adds nothing for a conversation with no log", async () => {
		const ctx = makeContext();

		expect(await ingestConversation({ ctx, projectKey: KEY, claudeSessionId: "missing" })).toBe(0);
		expect(ctx.store.sessions({ projectKey: KEY })).toEqual([]);
	});

	it("adds nothing for a log id that is not safe, without throwing", async () => {
		expect(await ingestConversation({ ctx: makeContext(), projectKey: KEY, claudeSessionId: "../escape" })).toBe(0);
	});

	it("reads the joined log of a /clear-joined conversation", async () => {
		await writeLog({ logId: "first", lines: [line({ logId: "first", offset: 0, fields: { kind: "started", by: "hook" } })] });
		const presence = resolvePresenceFile({ projectKey: KEY, claudeSessionId: "second" });
		await mkdir(path.dirname(presence), { recursive: true });
		await writeFile(
			presence,
			JSON.stringify({
				v: 1,
				claudeSessionId: "second",
				sessionId: "first",
				state: "working",
				at: "2026-12-06T10:00:00.000Z",
				hookEvent: "SessionStart",
			}),
			"utf-8",
		);
		const ctx = makeContext();

		expect(await ingestConversation({ ctx, projectKey: KEY, claudeSessionId: "second" })).toBe(1);
		expect(ctx.store.sessions({ projectKey: KEY })[0]?.sessionId).toBe("first");
	});
});
