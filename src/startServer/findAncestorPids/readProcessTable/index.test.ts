import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "node:events";

const { mockSpawn, mockReaddir, mockReadFile } = vi.hoisted(() => ({
	mockSpawn: vi.fn(),
	mockReaddir: vi.fn(),
	mockReadFile: vi.fn(),
}));

vi.mock("node:child_process", () => ({ spawn: mockSpawn }));
vi.mock("node:fs/promises", () => ({ readdir: mockReaddir, readFile: mockReadFile }));

import readProcessTable from "./index.js";

/** A stand-in child that answers on the next tick with `stdout` and `code`, or errors. */
function answerWith({ stdout, code, error }: { stdout?: string; code?: number; error?: Error }) {
	const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter & { setEncoding: () => void }; kill: ReturnType<typeof vi.fn> };
	child.stdout = Object.assign(new EventEmitter(), { setEncoding: () => undefined });
	child.kill = vi.fn();
	mockSpawn.mockReturnValue(child);
	queueMicrotask(() => {
		if (error) return void child.emit("error", error);
		if (stdout !== undefined) child.stdout.emit("data", stdout);
		child.emit("close", code ?? 0);
	});
	return child;
}

beforeEach(() => {
	vi.clearAllMocks();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("readProcessTable", () => {
	it("win32: asks windowless PowerShell for the CIM process list and parses its pairs", async () => {
		answerWith({ stdout: "100 4\r\n200 100\r\n" });

		const table = await readProcessTable({ platform: "win32" });

		const [command, args, options] = mockSpawn.mock.calls[0];
		expect(command).toBe("powershell.exe");
		expect(args.slice(0, 3)).toEqual(["-NoProfile", "-NonInteractive", "-Command"]);
		expect(args[3]).toContain("Get-CimInstance Win32_Process");
		expect(args[3]).toContain("ParentProcessId");
		expect(options).toEqual({ stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
		expect([...table!]).toEqual([[100, 4], [200, 100]]);
	});

	it.each(["darwin", "freebsd"] as const)("%s: runs ps once and parses its pairs", async (platform) => {
		answerWith({ stdout: "  1     0\n 50     1\n" });

		const table = await readProcessTable({ platform });

		expect(mockSpawn).toHaveBeenCalledTimes(1);
		expect(mockSpawn.mock.calls[0].slice(0, 2)).toEqual(["ps", ["-A", "-o", "pid=,ppid="]]);
		expect([...table!]).toEqual([[1, 0], [50, 1]]);
	});

	it("linux: reads /proc and spawns nothing", async () => {
		mockReaddir.mockResolvedValue(["1", "77"]);
		mockReadFile.mockImplementation(async (path: string) =>
			path === "/proc/1/stat" ? "1 (init) S 0 1 1" : "77 (node) S 1 77 77",
		);

		const table = await readProcessTable({ platform: "linux" });

		expect(mockSpawn).not.toHaveBeenCalled();
		expect([...table!]).toEqual([[1, 0], [77, 1]]);
	});

	it("returns null when the spawn fails", async () => {
		answerWith({ error: new Error("ENOENT") });

		expect(await readProcessTable({ platform: "win32" })).toBeNull();
	});

	it("returns null on a non-zero exit", async () => {
		answerWith({ stdout: "100 4\n", code: 1 });

		expect(await readProcessTable({ platform: "win32" })).toBeNull();
	});

	it("returns null on garbage output", async () => {
		answerWith({ stdout: "not a table" });

		expect(await readProcessTable({ platform: "darwin" })).toBeNull();
	});

	it("returns null when /proc cannot be listed", async () => {
		mockReaddir.mockRejectedValue(new Error("EACCES"));

		expect(await readProcessTable({ platform: "linux" })).toBeNull();
	});

	it("returns null and kills the child after 5 000 ms without an answer", async () => {
		vi.useFakeTimers();
		const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter & { setEncoding: () => void }; kill: ReturnType<typeof vi.fn> };
		child.stdout = Object.assign(new EventEmitter(), { setEncoding: () => undefined });
		child.kill = vi.fn();
		mockSpawn.mockReturnValue(child);

		const result = readProcessTable({ platform: "win32" });
		await vi.advanceTimersByTimeAsync(4999);
		expect(child.kill).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);

		expect(child.kill).toHaveBeenCalledTimes(1);
		expect(await result).toBeNull();
	});

	it("linux: returns null after 5 000 ms when /proc does not answer", async () => {
		vi.useFakeTimers();
		mockReaddir.mockReturnValue(new Promise(() => undefined));

		const result = readProcessTable({ platform: "linux" });
		await vi.advanceTimersByTimeAsync(5000);

		expect(await result).toBeNull();
	});
});
