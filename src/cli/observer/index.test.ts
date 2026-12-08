import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./start/index.js", () => ({ default: vi.fn() }));
vi.mock("./stop/index.js", () => ({ default: vi.fn() }));
vi.mock("./scan/index.js", () => ({ default: vi.fn() }));

import runObserver from "./index.js";
import scan from "./scan/index.js";
import start from "./start/index.js";
import stop from "./stop/index.js";

const startMock = vi.mocked(start);
const stopMock = vi.mocked(stop);
const scanMock = vi.mocked(scan);

describe("runObserver", () => {
	let stderr: string;
	let originalErr: typeof process.stderr.write;

	beforeEach(() => {
		vi.clearAllMocks();
		startMock.mockResolvedValue(10);
		stopMock.mockResolvedValue(11);
		scanMock.mockResolvedValue(12);
		stderr = "";
		originalErr = process.stderr.write;
		process.stderr.write = ((chunk: string) => {
			stderr += chunk;
			return true;
		}) as typeof process.stderr.write;
	});

	afterEach(() => {
		process.stderr.write = originalErr;
	});

	it("dispatches start with the rest, the project root and the entry script", async () => {
		await expect(
			runObserver({ args: ["start", "--detach", "--port", "5"], projectRoot: "/p", entryScript: "/pkg/index.js" }),
		).resolves.toBe(10);
		expect(startMock).toHaveBeenCalledWith({ args: ["--detach", "--port", "5"], projectRoot: "/p", entryScript: "/pkg/index.js" });
	});

	it("defaults the entry script to the one this process runs from", async () => {
		await runObserver({ args: ["start"], projectRoot: "/p" });
		expect(startMock).toHaveBeenCalledWith({ args: [], projectRoot: "/p", entryScript: process.argv[1] });
	});

	it("dispatches stop and scan with the rest", async () => {
		await expect(runObserver({ args: ["stop", "--force"], projectRoot: "/p" })).resolves.toBe(11);
		expect(stopMock).toHaveBeenCalledWith({ args: ["--force"] });
		await expect(runObserver({ args: ["scan"], projectRoot: "/p" })).resolves.toBe(12);
		expect(scanMock).toHaveBeenCalledWith({ args: [] });
	});

	it.each([[[]], [["view"]], [["upgrade"]]])("prints the group usage on stderr and returns 2 for %j", async (args) => {
		await expect(runObserver({ args, projectRoot: "/p" })).resolves.toBe(2);
		expect(stderr).toContain("observer start [--detach] [--port <n>]");
		expect(startMock).not.toHaveBeenCalled();
		expect(stopMock).not.toHaveBeenCalled();
		expect(scanMock).not.toHaveBeenCalled();
	});
});
