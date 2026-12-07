import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import readSetting from "./index.js";

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return { ...actual, readFile: vi.fn(actual.readFile) };
});

const defaults = {
	version: 1,
	noticeShownAt: null,
	enabled: false,
	enabledSince: null,
	disabledBy: null,
	installId: null,
	lastHandledDay: null,
};

const unreadable = { ...defaults, disabledBy: "unreadable" };

const full = {
	version: 1,
	noticeShownAt: "2026-12-01T10:02:11.000Z",
	enabled: true,
	enabledSince: "2026-12-01",
	disabledBy: null,
	installId: "8b0c5f0e-3c1e-4a57-9b1d-2f1f6e0a4c3d",
	lastHandledDay: "2026-12-02",
};

let home: string;

beforeEach(async () => {
	home = await mkdtemp(path.join(tmpdir(), "aide-readsetting-"));
	vi.stubEnv("AIDEMD_HOME", home);
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(home, { recursive: true, force: true });
});

describe("readSetting", () => {
	it("returns the defaults when the file is missing", async () => {
		expect(await readSetting()).toEqual(defaults);
	});

	it("returns the unreadable setting when the setting file is a folder", async () => {
		await mkdir(path.join(home, "telemetry.json"));

		expect(await readSetting()).toEqual(unreadable);
	});

	it.each([
		["garbage", "{{{"],
		["an empty object", "{}"],
		["version 2", JSON.stringify({ ...full, version: 2 })],
	])("returns the unreadable setting for %s", async (_name, text) => {
		await writeFile(path.join(home, "telemetry.json"), text, "utf8");

		expect(await readSetting()).toEqual(unreadable);
	});

	it("retries a transient lock instead of taking it for a broken file", async () => {
		await writeFile(path.join(home, "telemetry.json"), `${JSON.stringify(full, null, 2)}
`, "utf8");
		const locked = Object.assign(new Error("busy"), { code: "EBUSY" });
		vi.mocked(readFile).mockRejectedValueOnce(locked);

		expect(await readSetting()).toEqual(full);
	});

	it("returns the unreadable setting when a lock outlasts the retries", async () => {
		await writeFile(path.join(home, "telemetry.json"), `${JSON.stringify(full, null, 2)}
`, "utf8");
		const denied = Object.assign(new Error("denied"), { code: "EACCES" });
		vi.mocked(readFile).mockRejectedValue(denied);

		try {
			expect(await readSetting()).toEqual(unreadable);
		} finally {
			vi.mocked(readFile).mockReset();
			const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
			vi.mocked(readFile).mockImplementation(actual.readFile);
		}
	});

	it("reads a full valid file unchanged", async () => {
		await writeFile(path.join(home, "telemetry.json"), `${JSON.stringify(full, null, 2)}\n`, "utf8");

		expect(await readSetting()).toEqual(full);
	});

	it("creates no file or folder under AIDEMD_HOME", async () => {
		await readSetting();

		expect(existsSync(path.join(home, "telemetry.json"))).toBe(false);
		expect(await readdir(home)).toEqual([]);
	});

	it("creates nothing even when the app-data folder does not exist yet", async () => {
		const missing = path.join(home, "not-created");
		vi.stubEnv("AIDEMD_HOME", missing);

		await readSetting();

		expect(existsSync(missing)).toBe(false);
	});
});
