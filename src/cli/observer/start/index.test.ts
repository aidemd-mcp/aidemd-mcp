import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./serve/index.js", () => ({ default: vi.fn() }));
vi.mock("@/observer/findRunningObserver/index.js", () => ({ default: vi.fn() }));
vi.mock("../../shared/launchObserver/index.js", () => ({ default: vi.fn() }));
vi.mock("./awaitAnswer/index.js", () => ({ default: vi.fn(), DETACH_TIMEOUT_MS: 10_000, POLL_INTERVAL_MS: 250 }));
vi.mock("./buildLink/index.js", () => ({ default: vi.fn() }));
vi.mock("@/util/readPackageVersion/index.js", () => ({ default: vi.fn(() => "0.27.0") }));

import findRunningObserver from "@/observer/findRunningObserver/index.js";
import launchObserver from "../../shared/launchObserver/index.js";
import awaitAnswer from "./awaitAnswer/index.js";
import buildLink from "./buildLink/index.js";
import start from "./index.js";
import serve from "./serve/index.js";

const serveMock = vi.mocked(serve);
const findMock = vi.mocked(findRunningObserver);
const launchMock = vi.mocked(launchObserver);
const awaitMock = vi.mocked(awaitAnswer);
const buildLinkMock = vi.mocked(buildLink);

const LINK = "http://127.0.0.1:24680/?token=abc";
const projectRoot = "/project/root";
const entryScript = "/pkg/dist/index.js";
const observer = { address: "http://127.0.0.1:24680", port: 24680, token: "abc", pid: 4242, version: "0.27.0" };
const OLDER_NOTE =
	"It runs version 0.26.0, older than this install (0.27.0). Run aidemd-mcp observer stop, then aidemd-mcp observer start to switch to 0.27.0.\n";

describe("start", () => {
	let stdout: string;
	let stderr: string;
	let originalOut: typeof process.stdout.write;
	let originalErr: typeof process.stderr.write;
	let originalEnvPort: string | undefined;

	beforeEach(() => {
		vi.clearAllMocks();
		buildLinkMock.mockResolvedValue(LINK);
		serveMock.mockResolvedValue(0);
		originalEnvPort = process.env.AIDE_OBSERVER_PORT;
		delete process.env.AIDE_OBSERVER_PORT;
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
	});

	afterEach(() => {
		process.stdout.write = originalOut;
		process.stderr.write = originalErr;
		if (originalEnvPort === undefined) delete process.env.AIDE_OBSERVER_PORT;
		else process.env.AIDE_OBSERVER_PORT = originalEnvPort;
	});

	describe("foreground", () => {
		it("serves with the project root and returns its code", async () => {
			serveMock.mockResolvedValue(7);
			await expect(start({ args: [], projectRoot, entryScript })).resolves.toBe(7);
			expect(serveMock).toHaveBeenCalledWith({ projectRoot });
			expect(launchMock).not.toHaveBeenCalled();
		});

		it("passes --port to serve", async () => {
			await start({ args: ["--port", "5"], projectRoot, entryScript });
			expect(serveMock).toHaveBeenCalledWith({ port: 5, projectRoot });
		});
	});

	describe("--detach with an observer already answering", () => {
		it.each([
			["the same version", "0.27.0", ""],
			["a newer version", "0.28.0", ""],
			["an older version", "0.26.0", OLDER_NOTE],
		])("prints the already-running line for %s, launches nothing and returns 0", async (_label, version, note) => {
			findMock.mockResolvedValue({ ...observer, version });
			await expect(start({ args: ["--detach"], projectRoot, entryScript })).resolves.toBe(0);
			expect(stdout).toBe(`Observer already running at ${LINK}\n${note}`);
			expect(launchMock).not.toHaveBeenCalled();
			expect(serveMock).not.toHaveBeenCalled();
		});

		it("adds the port note when the observer is not on the port asked for", async () => {
			findMock.mockResolvedValue({ ...observer, address: "http://127.0.0.1:24683", port: 24683 });
			await start({ args: ["--detach", "--port", "24680"], projectRoot, entryScript });
			expect(stdout).toContain("Port 24680 was not used; the observer is on port 24683.\n");
		});
	});

	describe("--detach with nothing answering", () => {
		beforeEach(() => {
			findMock.mockResolvedValue(null);
		});

		it("launches once with no flags, waits and prints the started line", async () => {
			awaitMock.mockResolvedValue(observer);
			await expect(start({ args: ["--detach"], projectRoot, entryScript })).resolves.toBe(0);
			expect(launchMock).toHaveBeenCalledTimes(1);
			expect(launchMock).toHaveBeenCalledWith({ entryScript, flags: [] });
			expect(awaitMock).toHaveBeenCalledWith({ timeoutMs: 10_000, intervalMs: 250 });
			expect(stdout).toBe(`Observer running at ${LINK} (in the background)\n`);
		});

		it("passes --port to the launch", async () => {
			awaitMock.mockResolvedValue(observer);
			await start({ args: ["--detach", "--port", "5"], projectRoot, entryScript });
			expect(launchMock).toHaveBeenCalledWith({ entryScript, flags: ["--port", "5"] });
		});

		it("adds the older note when another start won the race with an older version", async () => {
			awaitMock.mockResolvedValue({ ...observer, version: "0.26.0" });
			await start({ args: ["--detach"], projectRoot, entryScript });
			expect(stdout).toBe(`Observer running at ${LINK} (in the background)\n${OLDER_NOTE}`);
		});

		it("reports not-started on stderr and returns 1 when nothing answers", async () => {
			awaitMock.mockResolvedValue(null);
			await expect(start({ args: ["--detach"], projectRoot, entryScript })).resolves.toBe(1);
			expect(stderr).toBe(
				"Observer not started: no observer answered within 10 seconds; run aidemd-mcp observer start without --detach to see why\n",
			);
			expect(stdout).toBe("");
		});

		it("reports not-started and returns 1 when the link cannot be built", async () => {
			awaitMock.mockResolvedValue(observer);
			buildLinkMock.mockRejectedValue(new Error("runtime folder is inside the project"));
			await expect(start({ args: ["--detach"], projectRoot, entryScript })).resolves.toBe(1);
			expect(stderr).toBe("Observer not started: runtime folder is inside the project\n");
		});

		it("exits 1 naming a bad AIDE_OBSERVER_PORT and launches nothing", async () => {
			process.env.AIDE_OBSERVER_PORT = "abc";
			await expect(start({ args: ["--detach"], projectRoot, entryScript })).resolves.toBe(1);
			expect(stderr).toContain("AIDE_OBSERVER_PORT");
			expect(launchMock).not.toHaveBeenCalled();
		});
	});

	it("exits 2 on stderr for an unknown argument, starting nothing", async () => {
		await expect(start({ args: ["--kanban", "x"], projectRoot, entryScript })).resolves.toBe(2);
		expect(stderr).toContain('Error: Unknown argument "--kanban".');
		expect(stderr).toContain("Usage: ");
		expect(serveMock).not.toHaveBeenCalled();
		expect(launchMock).not.toHaveBeenCalled();
	});

	it("prints usage on stdout and returns 2 for --help", async () => {
		await expect(start({ args: ["--help"], projectRoot, entryScript })).resolves.toBe(2);
		expect(stdout).toContain("Usage: ");
		expect(serveMock).not.toHaveBeenCalled();
	});
});
