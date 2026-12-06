import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "node:events";

const { mockSpawn } = vi.hoisted(() => ({ mockSpawn: vi.fn() }));

vi.mock("node:child_process", () => ({ spawn: mockSpawn }));

import spawnText from "./index.js";

/** A stand-in child process: emit on `stdout` and on the child itself. */
function makeChild() {
	const child = new EventEmitter() as EventEmitter & {
		stdout: EventEmitter & { setEncoding: ReturnType<typeof vi.fn> };
		kill: ReturnType<typeof vi.fn>;
	};
	child.stdout = Object.assign(new EventEmitter(), { setEncoding: vi.fn() });
	child.kill = vi.fn();
	return child;
}

beforeEach(() => {
	vi.clearAllMocks();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("spawnText", () => {
	it("starts the command with no window and no stdin or stderr", () => {
		mockSpawn.mockReturnValue(makeChild());

		void spawnText({ command: "ps", args: ["-A"], timeoutMs: 1000 });

		expect(mockSpawn).toHaveBeenCalledWith("ps", ["-A"], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
	});

	it("returns the stdout of a command that exits 0", async () => {
		const child = makeChild();
		mockSpawn.mockReturnValue(child);

		const result = spawnText({ command: "ps", args: [], timeoutMs: 1000 });
		child.stdout.emit("data", "1 0\n");
		child.stdout.emit("data", "2 1\n");
		child.emit("close", 0);

		expect(await result).toBe("1 0\n2 1\n");
	});

	it("returns null on a spawn error", async () => {
		const child = makeChild();
		mockSpawn.mockReturnValue(child);

		const result = spawnText({ command: "powershell.exe", args: [], timeoutMs: 1000 });
		child.emit("error", new Error("ENOENT"));

		expect(await result).toBeNull();
	});

	it("returns null on a non-zero exit", async () => {
		const child = makeChild();
		mockSpawn.mockReturnValue(child);

		const result = spawnText({ command: "ps", args: [], timeoutMs: 1000 });
		child.stdout.emit("data", "1 0\n");
		child.emit("close", 1);

		expect(await result).toBeNull();
	});

	it("kills the child and returns null when it has not answered in time", async () => {
		vi.useFakeTimers();
		const child = makeChild();
		mockSpawn.mockReturnValue(child);

		const result = spawnText({ command: "ps", args: [], timeoutMs: 5000 });
		await vi.advanceTimersByTimeAsync(5000);

		expect(child.kill).toHaveBeenCalledTimes(1);
		expect(await result).toBeNull();
	});

	it("does not kill a child that answered before the deadline", async () => {
		vi.useFakeTimers();
		const child = makeChild();
		mockSpawn.mockReturnValue(child);

		const result = spawnText({ command: "ps", args: [], timeoutMs: 5000 });
		child.emit("close", 0);
		await vi.advanceTimersByTimeAsync(5000);

		expect(child.kill).not.toHaveBeenCalled();
		expect(await result).toBe("");
	});
});
