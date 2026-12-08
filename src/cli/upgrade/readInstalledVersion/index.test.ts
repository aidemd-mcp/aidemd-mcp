import { beforeEach, describe, expect, it, vi } from "vitest";

const execMock = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ exec: execMock }));

import readInstalledVersion from "./index.js";

const LISTING = JSON.stringify({ dependencies: { "@aidemd-mcp/aidemd-mcp": { version: "0.27.0" } } });

/** Makes the mocked exec call back the way promisify(exec) expects. */
function answers(error: unknown, stdout: string): void {
	execMock.mockImplementation((_command: string, _options: unknown, callback: (error: unknown, result: unknown) => void) => {
		callback(error, { stdout, stderr: "" });
	});
}

beforeEach(() => {
	execMock.mockReset();
});

describe("readInstalledVersion", () => {
	it("returns the version npm lists, asking with a 30-second timeout", async () => {
		answers(null, LISTING);
		await expect(readInstalledVersion()).resolves.toEqual({ data: "0.27.0" });
		expect(execMock.mock.calls[0]?.[0]).toBe("npm ls -g @aidemd-mcp/aidemd-mcp --depth=0 --json");
		expect(execMock.mock.calls[0]?.[1]).toEqual({ timeout: 30000 });
	});

	it("still reads the JSON when npm exits non-zero", async () => {
		answers(Object.assign(new Error("exit 1"), { stdout: LISTING }), "");
		await expect(readInstalledVersion()).resolves.toEqual({ data: "0.27.0" });
	});

	it("is timed-out when npm was killed", async () => {
		answers(Object.assign(new Error("killed"), { killed: true }), "");
		expect((await readInstalledVersion()).error?.code).toBe("timed-out");
	});

	it("is npm-unavailable when npm cannot start and printed nothing", async () => {
		answers(Object.assign(new Error("spawn npm ENOENT"), { code: "ENOENT" }), "");
		expect((await readInstalledVersion()).error?.code).toBe("npm-unavailable");
	});

	it("is npm-unavailable when npm succeeds with no output", async () => {
		answers(null, "  ");
		expect((await readInstalledVersion()).error?.code).toBe("npm-unavailable");
	});

	it("passes a listing without the package through as not-installed", async () => {
		answers(null, "{}");
		expect((await readInstalledVersion()).error?.code).toBe("not-installed");
	});
});
