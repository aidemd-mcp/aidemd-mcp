import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const NOW = new Date("2026-12-04T10:00:00.000Z");

type RecordAgent = typeof import("./index.js").default;

let home: string;
let recordAgent: RecordAgent;

function dayFolder(): string {
	return path.join(home, "telemetry", "tally", "2026-12-04");
}

function readAllText(): string {
	return fs
		.readdirSync(dayFolder())
		.map((file) => fs.readFileSync(path.join(dayFolder(), file), "utf8"))
		.join("");
}

beforeEach(async () => {
	home = fs.mkdtempSync(path.join(os.tmpdir(), "aide-agent-"));
	vi.stubEnv("AIDEMD_HOME", home);
	vi.resetModules();
	recordAgent = (await import("./index.js")).default;
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	fs.rmSync(home, { recursive: true, force: true });
});

describe("recordAgent", () => {
	it("appends exactly one agent line and never the raw client name", async () => {
		await recordAgent({ clientName: "Claude-Code-Secret-Build", now: NOW });

		expect(readAllText()).toBe('{"agent":"claude-code"}\n');
		expect(readAllText()).not.toContain("Secret");
	});

	it("records other for an unknown or missing client name", async () => {
		await recordAgent({ clientName: undefined, now: NOW });

		expect(readAllText()).toBe('{"agent":"other"}\n');
	});

	it("resolves without throwing when the append fails", async () => {
		vi.spyOn(fs.promises, "appendFile").mockRejectedValue(Object.assign(new Error("busy"), { code: "EBUSY" }));

		await expect(recordAgent({ clientName: "cursor", now: NOW })).resolves.toBeUndefined();
	});

	it("appends one line for two calls, with the first call's kind", async () => {
		await recordAgent({ clientName: "cursor", now: NOW });
		await recordAgent({ clientName: "claude-code", now: NOW });

		expect(readAllText()).toBe('{"agent":"cursor"}\n');
	});

	it("appends one line for two calls made at the same time", async () => {
		await Promise.all([
			recordAgent({ clientName: "claude-code", now: NOW }),
			recordAgent({ clientName: "cursor", now: NOW }),
		]);

		expect(readAllText()).toBe('{"agent":"claude-code"}\n');
	});

	it("appends nothing on later calls after a first call whose append failed", async () => {
		const append = vi
			.spyOn(fs.promises, "appendFile")
			.mockRejectedValueOnce(Object.assign(new Error("busy"), { code: "EBUSY" }));

		await recordAgent({ clientName: "cursor", now: NOW });
		await recordAgent({ clientName: "cursor", now: NOW });

		expect(append).toHaveBeenCalledTimes(1);
	});
});
