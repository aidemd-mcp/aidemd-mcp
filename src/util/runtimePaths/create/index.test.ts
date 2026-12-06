import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, homedir: vi.fn(() => actual.homedir()) };
});

import { homedir } from "node:os";
import create from "./index.js";
import resolve from "../resolve/index.js";

const mockHomedir = vi.mocked(homedir);

let home: string;
let appData: string;
let project: string;

function stubAppData(folder: string) {
	vi.stubEnv("AIDEMD_HOME", path.join(folder, "aidemd"));
}

beforeEach(async () => {
	home = await mkdtemp(path.join(tmpdir(), "aide-create-home-"));
	appData = await mkdtemp(path.join(tmpdir(), "aide-create-appdata-"));
	project = await mkdtemp(path.join(tmpdir(), "aide-create-project-"));
	mockHomedir.mockReturnValue(home);
	stubAppData(appData);
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await Promise.all([home, appData, project].map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("create", () => {
	it("creates the runtime folder with its events and presence folders and returns the resolved paths", async () => {
		const paths = await create({ projectRoot: project });

		expect(paths).toEqual(resolve({ projectRoot: project }));
		expect(path.dirname(paths.folder)).toBe(path.join(appData, "aidemd"));
		expect(paths.eventsFolder).toBe(path.join(paths.folder, "events"));
		expect(paths.presenceFolder).toBe(path.join(paths.folder, "presence"));
		expect(existsSync(paths.eventsFolder)).toBe(true);
		expect(existsSync(paths.presenceFolder)).toBe(true);
		expect(await readdir(paths.folder)).toEqual(["events", "presence"]);
	});

	it("is a no-op for a presence folder that exists, and keeps files inside it", async () => {
		const first = await create({ projectRoot: project });
		const presence = path.join(first.presenceFolder, "claude.json");
		await writeFile(presence, "{}");

		await create({ projectRoot: project });

		expect(existsSync(presence)).toBe(true);
	});

	it("leaves an ended mark already on disk byte-for-byte and makes no ended folder of its own", async () => {
		const first = await create({ projectRoot: project });
		const endedFolder = path.join(first.folder, "ended");
		const mark = path.join(endedFolder, "old-session.json");
		const bytes = '{"endedAt":"2026-11-01T00:00:00.000Z"}';
		await mkdir(endedFolder);
		await writeFile(mark, bytes);

		await create({ projectRoot: project });

		expect(await readFile(mark, "utf-8")).toBe(bytes);
		expect(await readdir(endedFolder)).toEqual(["old-session.json"]);
	});

	it("succeeds on a second call and keeps a file already inside events", async () => {
		const first = await create({ projectRoot: project });
		const kept = path.join(first.eventsFolder, "session.jsonl");
		await writeFile(kept, "{}\n");

		const second = await create({ projectRoot: project });

		expect(second).toEqual(first);
		expect(existsSync(kept)).toBe(true);
	});

	it("writes nothing under the project root and no observer file", async () => {
		const paths = await create({ projectRoot: project });
		await create({ projectRoot: project });

		expect(await readdir(project)).toEqual([]);
		expect(existsSync(path.join(paths.folder, "observer.json"))).toBe(false);
		expect(await readdir(paths.folder)).toEqual(["events", "presence"]);
	});

	it("throws and creates nothing when the runtime folder would land inside the project", async () => {
		stubAppData(path.join(project, "state"));

		await expect(create({ projectRoot: project })).rejects.toThrow(project);

		expect(await readdir(project)).toEqual([]);
	});
});
