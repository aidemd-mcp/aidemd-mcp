import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import readLastHold from "./index.js";

const KEY = "alpha-3f9a2c";
const NOW = Date.parse("2026-12-06T10:00:00.000Z");

let appData: string;
let tick = 0;

function hold(kind: "halted" | "halt_cleared", holders: unknown[]): string {
	tick += 1;
	return JSON.stringify({ v: 2, ts: new Date(NOW + tick * 1000).toISOString(), sessionId: "conv", seq: tick, pid: 1, kind, holders });
}

function report(): string {
	tick += 1;
	return JSON.stringify({ v: 2, ts: new Date(NOW + tick * 1000).toISOString(), sessionId: "conv", seq: tick, pid: 1, kind: "prompt", text: "hi" });
}

async function writeLog(lines: string[]): Promise<void> {
	const file = resolveSessionLog({ projectKey: KEY, sessionId: "conv" });
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, lines.map((line) => `${line}\n`).join(""), "utf-8");
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-read-last-hold-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	tick = 0;
});

afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
});

describe("readLastHold", () => {
	it("reads not open for a log that does not exist, and for an unsafe id", async () => {
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: false });
		expect(await readLastHold({ projectKey: KEY, logId: "../escape" })).toEqual({ open: false });
	});

	it("reads not open for a log with no hold line", async () => {
		await writeLog([report()]);

		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: false });
	});

	it("reads the holders of the newest halted line, skipping reports after it", async () => {
		await writeLog([hold("halted", [{ sessionId: "old" }]), hold("halted", [{ sessionId: "a" }, { claudeSessionId: "b" }]), report()]);

		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({
			open: true,
			holders: [{ sessionId: "a" }, { claudeSessionId: "b" }],
		});
	});

	it("reads not open when a halt_cleared follows the halted line, and open again after a newer halted", async () => {
		await writeLog([hold("halted", [{ sessionId: "a" }]), hold("halt_cleared", [{ sessionId: "a" }])]);
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: false });

		await writeLog([hold("halted", [{ sessionId: "a" }]), hold("halt_cleared", [{ sessionId: "a" }]), hold("halted", [{ sessionId: "c" }])]);
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: true, holders: [{ sessionId: "c" }] });
	});

	it("skips a cut-off last line and a halted line with no holders", async () => {
		await writeLog([hold("halted", [{ sessionId: "a" }]), hold("halted", []), '{"v":2,"kind":"halt_cle']);

		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: true, holders: [{ sessionId: "a" }] });
	});

	it("finds a hold line buried under more than one read chunk of reports", async () => {
		const reports = Array.from({ length: 1500 }, () => report());
		await writeLog([hold("halted", [{ sessionId: "a" }]), ...reports]);

		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: true, holders: [{ sessionId: "a" }] });
	});

	it("reads a log of many reports and no hold line as not open", async () => {
		await writeLog(Array.from({ length: 3000 }, () => report()));

		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: false });
	});

	it("is not fooled by a report whose text says halted or halt_cleared", async () => {
		tick += 1;
		const chatter = JSON.stringify({ v: 2, ts: new Date(NOW + tick * 1000).toISOString(), sessionId: "conv", seq: tick, pid: 1, kind: "prompt", text: 'the "kind":"halted" line, then halt_cleared' });
		await writeLog([hold("halted", [{ sessionId: "a" }]), chatter]);
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: true, holders: [{ sessionId: "a" }] });

		await writeLog([chatter]);
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: false });
	});

	it("reads a hold line whose kind is spelled with a JSON escape, as a full parse would", async () => {
		const escaped = hold("halted", [{ sessionId: "a" }]).replace('"halted"', '"\u0068alted"');
		expect(escaped).toContain("\u0068");
		await writeLog([hold("halted", [{ sessionId: "old" }]), escaped]);

		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: true, holders: [{ sessionId: "a" }] });
	});

	it("reads the newest hold line again after the log grows and after it is rewritten shorter", async () => {
		await writeLog([hold("halted", [{ sessionId: "a" }]), report()]);
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: true, holders: [{ sessionId: "a" }] });

		await writeLog([hold("halted", [{ sessionId: "a" }]), report(), hold("halt_cleared", [{ sessionId: "a" }]), report()]);
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: false });

		await writeLog([report()]);
		expect(await readLastHold({ projectKey: KEY, logId: "conv" })).toEqual({ open: false });
	});

	it("parses no line of a log with no hold line, however long, because the raw-byte filter refuses each one", async () => {
		await writeLog(Array.from({ length: 3000 }, () => report()));
		const parse = vi.spyOn(JSON, "parse");

		const result = await readLastHold({ projectKey: KEY, logId: "conv" });
		const parsedLines = parse.mock.calls.filter(([text]) => typeof text === "string" && text.includes('"kind":"prompt"'));
		parse.mockRestore();

		expect(result).toEqual({ open: false });
		expect(parsedLines).toHaveLength(0);
	});

	it("parses only the hold line, not the reports newer than it", async () => {
		await writeLog([hold("halted", [{ sessionId: "a" }]), ...Array.from({ length: 500 }, () => report())]);
		const parse = vi.spyOn(JSON, "parse");

		const result = await readLastHold({ projectKey: KEY, logId: "conv" });
		const parsed = parse.mock.calls.map(([text]) => String(text));
		parse.mockRestore();

		expect(result).toEqual({ open: true, holders: [{ sessionId: "a" }] });
		expect(parsed.filter((text) => text.includes('"kind":"prompt"'))).toHaveLength(0);
		expect(parsed.filter((text) => text.includes('"kind":"halted"'))).toHaveLength(1);
	});
});
