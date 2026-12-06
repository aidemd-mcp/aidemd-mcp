import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse as parsePresence } from "@/service/session/records/shared/presenceRecord/index.js";
import create from "@/util/runtimePaths/create/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import writePresence from "./index.js";
import type { FixtureSession } from "@/observer/seedFixtures/types/index.js";

const NOW = Date.parse("2026-11-23T12:00:00.000Z");
const SESSION_ID = "20261123T113000000Z-abc123";

let base: string;
let projectRoot: string;

beforeEach(async () => {
	base = await mkdtemp(join(tmpdir(), "aide-write-presence-"));
	projectRoot = join(base, "project");
	vi.stubEnv("AIDEMD_HOME", join(base, "appdata", "aidemd"));
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(base, { recursive: true, force: true });
});

function makeSession(overrides: Partial<FixtureSession> = {}): FixtureSession {
	return {
		pid: "live",
		events: [
			{ offsetMin: 30, kind: "orchestration_began" },
			{ offsetMin: 12, kind: "prompt", text: "Continue." },
		],
		...overrides,
	};
}

/** The project key the fixture project resolves to, with its folders created. */
async function projectKeyOf(): Promise<string> {
	return (await create({ projectRoot })).projectKey;
}

/** Whether the project has an `ended` folder (retired: nothing makes one any more). */
async function hasEndedFolder(projectKey: string): Promise<boolean> {
	return stat(join(resolveRoot().root, projectKey, "ended")).then(
		() => true,
		() => false,
	);
}

describe("writePresence", () => {
	it("writes the presence linked to the session, aged by minutesAgo, under a fixture Claude id", async () => {
		await writePresence({ projectRoot, session: makeSession({ presence: { state: "waiting", minutesAgo: 7 } }), sessionId: SESSION_ID, now: NOW });

		const projectKey = await projectKeyOf();
		const file = resolvePresenceFile({ projectKey, claudeSessionId: `fixture-${SESSION_ID}` });
		const presence = parsePresence(JSON.parse(await readFile(file, "utf-8")));
		expect(presence).toMatchObject({
			claudeSessionId: `fixture-${SESSION_ID}`,
			sessionId: SESSION_ID,
			state: "waiting",
			hookEvent: "Stop",
			at: "2026-11-23T11:53:00.000Z",
		});
	});

	it.each([
		["working", "PostToolUse"],
		["waiting", "Stop"],
		["ended", "SessionEnd"],
	] as const)("records a %s presence from the %s hook", async (state, hookEvent) => {
		await writePresence({ projectRoot, session: makeSession({ presence: { state, minutesAgo: 1 } }), sessionId: SESSION_ID, now: NOW });

		const file = resolvePresenceFile({ projectKey: await projectKeyOf(), claudeSessionId: `fixture-${SESSION_ID}` });
		expect(JSON.parse(await readFile(file, "utf-8"))).toMatchObject({ state, hookEvent });
	});

	it("writes no ended folder for an ended presence, even one on a closed session, since a session's end is a line in its log", async () => {
		await writePresence({
			projectRoot,
			session: makeSession({ presence: { state: "ended", minutesAgo: 1 }, closedHow: "end_hook" }),
			sessionId: SESSION_ID,
			now: NOW,
		});

		const projectKey = await projectKeyOf();
		expect(await readdir(join(resolveRoot().root, projectKey, "presence"))).toEqual([`fixture-${SESSION_ID}.json`]);
		expect(await hasEndedFolder(projectKey)).toBe(false);
	});

	it("writes nothing for a session without a presence", async () => {
		await writePresence({ projectRoot, session: makeSession({ closedHow: "end_hook" }), sessionId: SESSION_ID, now: NOW });

		const projectKey = await projectKeyOf();
		expect(await readdir(join(resolveRoot().root, projectKey, "presence"))).toEqual([]);
		expect(await hasEndedFolder(projectKey)).toBe(false);
	});
});
