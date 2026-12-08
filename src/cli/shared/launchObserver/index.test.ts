import { describe, it, expect, beforeEach, vi } from "vitest";
import { EventEmitter } from "node:events";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));

import { spawn } from "node:child_process";
import launchObserver from "./index.js";

const spawnMock = vi.mocked(spawn);

function makeChild(): EventEmitter & { unref: ReturnType<typeof vi.fn> } {
	return Object.assign(new EventEmitter(), { unref: vi.fn() });
}

beforeEach(() => {
	spawnMock.mockReset();
});

describe("launchObserver", () => {
	it("spawns node on the entry script with observer start, detached, silent and windowless, then unrefs", () => {
		const child = makeChild();
		spawnMock.mockReturnValue(child as never);

		launchObserver({ entryScript: "/pkg/dist/index.js" });

		expect(spawnMock).toHaveBeenCalledTimes(1);
		expect(spawnMock).toHaveBeenCalledWith(process.execPath, ["/pkg/dist/index.js", "observer", "start"], {
			detached: true,
			stdio: "ignore",
			windowsHide: true,
		});
		expect(child.unref).toHaveBeenCalledTimes(1);
	});

	it("appends the flags after observer start, in order", () => {
		spawnMock.mockReturnValue(makeChild() as never);

		launchObserver({ entryScript: "/pkg/dist/index.js", flags: ["--port", "41234"] });

		expect(spawnMock.mock.calls[0]?.[1]).toEqual(["/pkg/dist/index.js", "observer", "start", "--port", "41234"]);
	});

	it("swallows an error event from the child", () => {
		const child = makeChild();
		spawnMock.mockReturnValue(child as never);

		launchObserver({ entryScript: "/pkg/dist/index.js" });

		expect(() => child.emit("error", new Error("ENOENT"))).not.toThrow();
	});

	it("swallows a synchronous spawn failure", () => {
		spawnMock.mockImplementation(() => {
			throw new Error("spawn EACCES");
		});

		expect(() => launchObserver({ entryScript: "/pkg/dist/index.js" })).not.toThrow();
	});
});
