import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));

import { spawn } from "node:child_process";
import runEntry from "./index.js";

const spawnMock = vi.mocked(spawn);

beforeEach(() => {
	spawnMock.mockReset();
});

describe("runEntry", () => {
	it("runs node on the entry with the arguments exactly, terminal attached and no shell", async () => {
		const child = new EventEmitter();
		spawnMock.mockReturnValue(child as never);

		const result = runEntry({ entry: "/g/dist/index.js", args: ["observer", "start", "--detach"] });
		child.emit("exit", 0);

		await expect(result).resolves.toBe(0);
		expect(spawnMock).toHaveBeenCalledWith(process.execPath, ["/g/dist/index.js", "observer", "start", "--detach"], {
			stdio: "inherit",
			windowsHide: true,
		});
	});

	it("returns the child's exit code", async () => {
		const child = new EventEmitter();
		spawnMock.mockReturnValue(child as never);
		const result = runEntry({ entry: "/g/index.js", args: [] });
		child.emit("exit", 3);
		await expect(result).resolves.toBe(3);
	});

	it("returns 1 for a signal exit and for a spawn error", async () => {
		const signalled = new EventEmitter();
		spawnMock.mockReturnValueOnce(signalled as never);
		const first = runEntry({ entry: "/g/index.js", args: [] });
		signalled.emit("exit", null);
		await expect(first).resolves.toBe(1);

		const failed = new EventEmitter();
		spawnMock.mockReturnValueOnce(failed as never);
		const second = runEntry({ entry: "/g/index.js", args: [] });
		failed.emit("error", new Error("ENOENT"));
		await expect(second).resolves.toBe(1);
	});
});
