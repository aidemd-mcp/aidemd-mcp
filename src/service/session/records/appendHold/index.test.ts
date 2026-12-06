import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolveEventLog from "@/util/runtimePaths/resolveEventLog/index.js";
import { schema } from "@/service/session/records/shared/schema/index.js";

type AppendHold = typeof import("./index.js").default;
type ReadLastHold = typeof import("../readLastHold/index.js").default;
type GetSession = typeof import("../record/session/index.js").default;

let appendHold: AppendHold;
let readLastHold: ReadLastHold;
let getSession: GetSession;
let appData: string;
let project: string;

beforeEach(async () => {
	vi.resetModules();
	appendHold = (await import("./index.js")).default;
	readLastHold = (await import("../readLastHold/index.js")).default;
	getSession = (await import("../record/session/index.js")).default;

	appData = await mkdtemp(path.join(tmpdir(), "aide-append-hold-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-append-hold-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
});

afterEach(async () => {
	expect(await readdir(project)).toEqual([]);
	vi.unstubAllEnvs();
	await Promise.all([appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("appendHold", () => {
	it("round-trips: a halted line reads open with its holders, a halt_cleared line closes it", async () => {
		const { projectKey } = resolve({ projectRoot: project });
		const logId = getSession().sessionId;
		const holders = [{ sessionId: "other-log" }, { claudeSessionId: "other-claude" }];

		expect(await appendHold({ projectRoot: project, kind: "halted", holders })).toEqual({ written: true });
		expect(await readLastHold({ projectKey, logId })).toEqual({ open: true, holders });

		expect(await appendHold({ projectRoot: project, kind: "halt_cleared", holders })).toEqual({ written: true });
		expect(await readLastHold({ projectKey, logId })).toEqual({ open: false });
	});

	it("stamps each hold line like a report, in the session's own log with rising seq", async () => {
		const holders = [{ sessionId: "other-log" }];

		await appendHold({ projectRoot: project, kind: "halted", holders });
		await appendHold({ projectRoot: project, kind: "halt_cleared", holders });

		const file = resolveEventLog({ projectRoot: project, sessionId: getSession().sessionId });
		const lines = (await readFile(file, "utf-8"))
			.split("\n")
			.filter((line) => line !== "")
			.map((line) => schema.parse(JSON.parse(line)));
		expect(lines.map((line) => line.kind)).toEqual(["halted", "halt_cleared"]);
		expect(lines[1].seq).toBeGreaterThan(lines[0].seq);
		expect(lines.every((line) => line.sessionId === getSession().sessionId && line.pid === process.pid && line.v === 2)).toBe(true);
	});

	it("writes nothing for an empty holder list", async () => {
		expect(await appendHold({ projectRoot: project, kind: "halted", holders: [] })).toEqual({ written: false });

		const { eventsFolder } = resolve({ projectRoot: project });
		expect(await readdir(eventsFolder).catch(() => [])).toEqual([]);
	});
});
