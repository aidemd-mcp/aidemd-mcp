import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import readIndex from "@/service/session/records/shared/statusIndex/readIndex/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import createLog from "./index.js";

const KEY = "alpha-3f9a2c";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;

function started(logId: string, by: "hook" | "server") {
	return build({ logId, pid: 100, now: NOW, fields: { kind: "started", by } });
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-create-log-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("createLog", () => {
	it("creates the log with exactly one line, then the open index entry stamped with its size", async () => {
		const line = started("conv", "hook");

		expect(await createLog({ projectKey: KEY, logId: "conv", line })).toBe("created");

		const file = resolveSessionLog({ projectKey: KEY, sessionId: "conv" });
		const text = await readFile(file, "utf-8");
		expect(text).toBe(`${JSON.stringify(line)}\n`);
		expect((await readIndex({ projectKey: KEY }))?.logs.conv).toEqual({ status: "open", size: (await stat(file)).size });
	});

	it("records a closed entry when the created line is a closed line", async () => {
		const line = build({
			logId: "conv",
			pid: 100,
			now: NOW,
			fields: { kind: "closed", how: "other_session", bySessionId: "closer" },
		});

		expect(await createLog({ projectKey: KEY, logId: "conv", line })).toBe("created");

		expect((await readIndex({ projectKey: KEY }))?.logs.conv).toMatchObject({ status: "closed", closedHow: "other_session" });
	});

	it("answers exists and writes nothing when the log is already there", async () => {
		const first = started("conv", "hook");
		await createLog({ projectKey: KEY, logId: "conv", line: first });

		expect(await createLog({ projectKey: KEY, logId: "conv", line: started("conv", "server") })).toBe("exists");

		expect(await readFile(resolveSessionLog({ projectKey: KEY, sessionId: "conv" }), "utf-8")).toBe(`${JSON.stringify(first)}\n`);
	});

	it("lets two racing creators produce one file with one started line", async () => {
		const results = await Promise.all([
			createLog({ projectKey: KEY, logId: "conv", line: started("conv", "hook") }),
			createLog({ projectKey: KEY, logId: "conv", line: started("conv", "server") }),
		]);

		expect([...results].sort()).toEqual(["created", "exists"]);
		const lines = (await readFile(resolveSessionLog({ projectKey: KEY, sessionId: "conv" }), "utf-8")).trim().split("\n");
		expect(lines).toHaveLength(1);
	});

	it("fails without throwing for an unsafe log id", async () => {
		expect(await createLog({ projectKey: KEY, logId: "../x", line: started("x", "hook") })).toBe("failed");
	});
});
