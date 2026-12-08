import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ObserverContext } from "../../types/index.js";

const SHOWN_AT = "2026-12-01T10:02:11.000Z";

let home: string;
const settingPath = () => path.join(home, "telemetry.json");

async function postOn(): Promise<{ status: number; body: Record<string, unknown> }> {
	vi.resetModules();
	const { default: postTelemetrySetting } = await import("./index.js");
	const sent = { status: 0, body: "" };
	const res = {
		writeHead: (status: number) => {
			sent.status = status;
		},
		end: (text: string) => {
			sent.body = text;
		},
	} as unknown as ServerResponse;
	await postTelemetrySetting({ req: {} as IncomingMessage, res, url: new URL("http://127.0.0.1/api/telemetry/setting/on"), params: { value: "on" }, ctx: {} as ObserverContext });
	return { status: sent.status, body: JSON.parse(sent.body) };
}

beforeEach(async () => {
	home = await mkdtemp(path.join(tmpdir(), "aide-post-setting-"));
	vi.stubEnv("AIDEMD_HOME", home);
	// Clear every CI marker the consent check reads, so a CI runner tests the same path as a user's machine.
	for (const name of ["CI", "GITHUB_ACTIONS", "GITLAB_CI", "BUILDKITE", "CIRCLECI", "TF_BUILD", "JENKINS_URL", "TEAMCITY_VERSION", "TRAVIS", "BITBUCKET_BUILD_NUMBER", "CODEBUILD_BUILD_ID"]) vi.stubEnv(name, "");
	vi.stubEnv("DO_NOT_TRACK", "");
	vi.stubEnv("AIDEMD_TELEMETRY_DISABLED", "");
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(home, { recursive: true, force: true });
});

describe("postTelemetrySetting route with a real setting file", () => {
	it("refuses an on with Read the notice first when the file is unreadable and no notice is recorded, leaving the file unchanged", async () => {
		const broken = '{"version": 1, "noticeSho';
		await writeFile(settingPath(), broken, "utf8");

		const { status, body } = await postOn();

		expect(status).toBe(409);
		expect(body).toEqual({ error: { message: "Read the notice first.", details: "notice-not-shown" } });
		expect(await readFile(settingPath(), "utf8")).toBe(broken);
	});

	it("turns on once the notice is recorded, even though the persisted setting says disabledBy unreadable", async () => {
		await writeFile(
			settingPath(),
			JSON.stringify({ version: 1, noticeShownAt: SHOWN_AT, enabled: false, enabledSince: null, disabledBy: "unreadable", installId: "8b0c5f0e-3c1e-4a57-9b1d-2f1f6e0a4c3d", lastHandledDay: null }),
			"utf8",
		);

		const { status } = await postOn();

		expect(status).toBe(200);
		const file = JSON.parse(await readFile(settingPath(), "utf8"));
		expect(file.enabled).toBe(true);
		expect(file.disabledBy).toBeNull();
	});
});
