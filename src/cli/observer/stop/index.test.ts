import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

vi.mock("@/util/readPackageVersion/index.js", () => ({ default: vi.fn(() => "0.27.0") }));
vi.mock("@/observer/findRunningObserver/index.js", () => ({ default: vi.fn() }));
vi.mock("@/observer/shared/requestShutdown/index.js", () => ({ default: vi.fn() }));
vi.mock("@/observer/shared/awaitExit/index.js", () => ({ default: vi.fn() }));
vi.mock("@/util/isProcessRunning/index.js", () => ({ default: vi.fn() }));
vi.mock("./endConfirmed/index.js", () => ({ default: vi.fn() }));

import findRunningObserver from "@/observer/findRunningObserver/index.js";
import awaitExit from "@/observer/shared/awaitExit/index.js";
import requestShutdown from "@/observer/shared/requestShutdown/index.js";
import isProcessRunning from "@/util/isProcessRunning/index.js";
import endConfirmed from "./endConfirmed/index.js";
import stop from "./index.js";

const findMock = vi.mocked(findRunningObserver);
const requestMock = vi.mocked(requestShutdown);
const awaitExitMock = vi.mocked(awaitExit);
const isRunningMock = vi.mocked(isProcessRunning);
const endMock = vi.mocked(endConfirmed);

const observer = { address: "http://127.0.0.1:24680", port: 24680, token: "t", pid: 4242, version: "0.26.0" };
const WHO = "version 0.26.0 (process 4242) at http://127.0.0.1:24680";

describe("stop", () => {
	let stdout: string;
	let stderr: string;
	let originalOut: typeof process.stdout.write;
	let originalErr: typeof process.stderr.write;
	let killSpy: MockInstance<typeof process.kill>;

	beforeEach(() => {
		vi.clearAllMocks();
		findMock.mockResolvedValue(observer);
		stdout = "";
		stderr = "";
		originalOut = process.stdout.write;
		originalErr = process.stderr.write;
		process.stdout.write = ((chunk: string) => {
			stdout += chunk;
			return true;
		}) as typeof process.stdout.write;
		process.stderr.write = ((chunk: string) => {
			stderr += chunk;
			return true;
		}) as typeof process.stderr.write;
		killSpy = vi.spyOn(process, "kill").mockImplementation(() => true);
	});

	afterEach(() => {
		process.stdout.write = originalOut;
		process.stderr.write = originalErr;
		expect(killSpy).not.toHaveBeenCalled();
		killSpy.mockRestore();
	});

	it("reports not running and sends nothing when no observer answers", async () => {
		findMock.mockResolvedValue(null);
		await expect(stop({ args: [] })).resolves.toBe(0);
		expect(stdout).toBe("Observer not running.\n");
		expect(requestMock).not.toHaveBeenCalled();
	});

	it("reports stopped when the request is accepted and the process exits", async () => {
		requestMock.mockResolvedValue("accepted");
		awaitExitMock.mockResolvedValue(true);
		await expect(stop({ args: [] })).resolves.toBe(0);
		expect(stdout).toBe(`Observer stopped: ${WHO}.\n`);
		expect(requestMock).toHaveBeenCalledWith({ observer, version: "0.27.0" });
		expect(awaitExitMock).toHaveBeenCalledWith({ pid: 4242, timeoutMs: 5_000, intervalMs: 100 });
	});

	it("reports stopped when the request failed but the process is gone", async () => {
		requestMock.mockResolvedValue("failed");
		awaitExitMock.mockResolvedValue(true);
		await expect(stop({ args: [] })).resolves.toBe(0);
		expect(stdout).toContain("Observer stopped: ");
	});

	it("reports stuck on timeout when the process does not exit, ending nothing", async () => {
		requestMock.mockResolvedValue("accepted");
		awaitExitMock.mockResolvedValue(false);
		await expect(stop({ args: [] })).resolves.toBe(1);
		expect(stderr).toContain("Observer not stopped: version 0.26.0 (process 4242) still runs at http://127.0.0.1:24680 5 seconds after the stop request.");
		expect(stderr).toContain("observer stop --force");
		expect(stdout).toBe("");
		expect(endMock).not.toHaveBeenCalled();
	});

	it("reports stuck when refused, without waiting", async () => {
		requestMock.mockResolvedValue("refused");
		await expect(stop({ args: [] })).resolves.toBe(1);
		expect(stderr).toContain("refused the stop request; it stops only for an AIDE newer than this one (0.27.0).");
		expect(awaitExitMock).not.toHaveBeenCalled();
		expect(endMock).not.toHaveBeenCalled();
	});

	describe("--force", () => {
		beforeEach(() => {
			requestMock.mockResolvedValue("accepted");
			awaitExitMock.mockResolvedValue(false);
		});

		it("reports ended by force when the confirmed process is ended", async () => {
			endMock.mockResolvedValue("ended");
			await expect(stop({ args: ["--force"] })).resolves.toBe(0);
			expect(endMock).toHaveBeenCalledTimes(1);
			expect(endMock).toHaveBeenCalledWith({ observer });
			expect(stdout).toContain("Observer ended by force: ");
		});

		it("reports stuck when the process is no longer confirmed and still runs", async () => {
			endMock.mockResolvedValue("unconfirmed");
			isRunningMock.mockReturnValue(true);
			await expect(stop({ args: ["--force"] })).resolves.toBe(1);
			expect(stderr).toContain("no longer answers as the recorded observer");
		});

		it("reports stopped when the process is gone after all", async () => {
			endMock.mockResolvedValue("unconfirmed");
			isRunningMock.mockReturnValue(false);
			await expect(stop({ args: ["--force"] })).resolves.toBe(0);
			expect(stdout).toContain("Observer stopped: ");
		});

		it("reports stuck when the process survived being ended", async () => {
			endMock.mockResolvedValue("survived");
			await expect(stop({ args: ["--force"] })).resolves.toBe(1);
			expect(stderr).toContain("still runs after being ended by force");
		});

		it("also ends a confirmed process after a refusal", async () => {
			requestMock.mockResolvedValue("refused");
			endMock.mockResolvedValue("ended");
			await expect(stop({ args: ["--force"] })).resolves.toBe(0);
			expect(awaitExitMock).not.toHaveBeenCalled();
			expect(endMock).toHaveBeenCalledTimes(1);
		});

		it("does not end anything when the process exited on its own", async () => {
			awaitExitMock.mockResolvedValue(true);
			await expect(stop({ args: ["--force"] })).resolves.toBe(0);
			expect(endMock).not.toHaveBeenCalled();
		});
	});

	it("stops an observer newer than this CLI when it accepts", async () => {
		findMock.mockResolvedValue({ ...observer, version: "0.28.0" });
		requestMock.mockResolvedValue("accepted");
		awaitExitMock.mockResolvedValue(true);
		await expect(stop({ args: [] })).resolves.toBe(0);
		expect(stdout).toContain("version 0.28.0");
	});

	it("exits 2 with the usage on stderr for an unknown argument, finding nothing", async () => {
		await expect(stop({ args: ["now"] })).resolves.toBe(2);
		expect(stderr).toContain('Error: Unknown argument "now".');
		expect(stderr).toContain("Usage: ");
		expect(findMock).not.toHaveBeenCalled();
	});

	it("prints usage on stdout and exits 2 for --help", async () => {
		await expect(stop({ args: ["--help"] })).resolves.toBe(2);
		expect(stdout).toContain("Usage: ");
		expect(findMock).not.toHaveBeenCalled();
	});
});
