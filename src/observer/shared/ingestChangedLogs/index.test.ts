import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appendFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import createEventStore from "../../createEventStore/index.js";
import type { ObserverContext } from "../../types/index.js";
import ingestChangedLogs from "./index.js";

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
	appData = await mkdtemp(path.join(tmpdir(), "aide-ingest-changed-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("ingestChangedLogs", () => {
	it("learns a closing another session appended into a conversation that never pinged", async () => {
		await writeLog({ logId: "target", lines: [line({ logId: "target", offset: 0, fields: { kind: "started", by: "hook" } })] });
		const ctx = makeContext();
		expect(await ingestChangedLogs({ ctx, projectKey: KEY })).toBe(1);

		await appendFile(
			resolveSessionLog({ projectKey: KEY, sessionId: "target" }),
			line({ logId: "target", offset: 1000, fields: { kind: "closed", how: "other_session", bySessionId: "closer" } }),
			"utf-8",
		);

		expect(await ingestChangedLogs({ ctx, projectKey: KEY })).toBe(1);
		expect(ctx.store.sessions({ projectKey: KEY })[0]?.events.map((event) => event.kind)).toEqual(["started", "closed"]);
	});

	it("reads only a log that grew, and a second call over unchanged logs adds nothing", async () => {
		await writeLog({ logId: "one", lines: [line({ logId: "one", offset: 0, fields: { kind: "started", by: "hook" } })] });
		await writeLog({ logId: "two", lines: [line({ logId: "two", offset: 0, fields: { kind: "started", by: "hook" } })] });
		const ctx = makeContext();
		expect(await ingestChangedLogs({ ctx, projectKey: KEY })).toBe(2);
		expect(await ingestChangedLogs({ ctx, projectKey: KEY })).toBe(0);

		await appendFile(
			resolveSessionLog({ projectKey: KEY, sessionId: "two" }),
			line({ logId: "two", offset: 1000, fields: { kind: "reopened", by: "report" } }),
			"utf-8",
		);

		expect(await ingestChangedLogs({ ctx, projectKey: KEY })).toBe(1);
	});

	it("adds nothing for a project with no logs, without throwing", async () => {
		expect(await ingestChangedLogs({ ctx: makeContext(), projectKey: KEY })).toBe(0);
	});
});
