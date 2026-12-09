import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The test owns the port list: the real list is never walked, so no real port (24680 included) is bound.
const portList = vi.hoisted(() => ({ ports: [] as number[] }));

vi.mock("@/service/session/records/shared/protocol/index.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/service/session/records/shared/protocol/index.js")>();
	return {
		default: {
			...actual.default,
			get ports() {
				return portList.ports;
			},
		},
	};
});
// No detached child is spawned: the launch starts an in-process observer, see launchInProcess below.
vi.mock("../../shared/launchObserver/index.js", () => ({ default: vi.fn() }));

import findRunningObserver from "@/observer/findRunningObserver/index.js";
import startObserver from "@/observer/index.js";
import launchObserver from "../../shared/launchObserver/index.js";
import start from "./index.js";

const launchMock = vi.mocked(launchObserver);
const TEST_TIMEOUT_MS = 5000;
const entryScript = "/unused/dist/index.js";

/** A port that was free a moment ago: bound on 0, read, then released. */
async function findFreePort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", () => done()));
	const address = server.address();
	if (address === null || typeof address === "string") throw new Error("held server has no port");
	await new Promise<void>((done) => server.close(() => done()));
	return address.port;
}

describe("start from a folder holding AIDEMD_HOME", () => {
	let appData: string | undefined;
	let stdout: string;
	let stderr: string;
	let originalOut: typeof process.stdout.write;
	let originalErr: typeof process.stderr.write;
	let originalAidemdHome: string | undefined;
	let originalEnvPort: string | undefined;
	let observers: Promise<Awaited<ReturnType<typeof startObserver>>>[];

	/** Starts an in-process observer on `port` and keeps it for cleanup. */
	function launchInProcess({ port }: { port: number }): Promise<Awaited<ReturnType<typeof startObserver>>> {
		const observer = startObserver({ port });
		observers.push(observer);
		return observer;
	}

	beforeEach(() => {
		vi.clearAllMocks();
		observers = [];
		originalAidemdHome = process.env.AIDEMD_HOME;
		originalEnvPort = process.env.AIDE_OBSERVER_PORT;
		appData = mkdtempSync(join(tmpdir(), "aide-start-appdata-"));
		process.env.AIDEMD_HOME = join(appData, "aidemd");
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

	afterEach(async () => {
		process.stdout.write = originalOut;
		process.stderr.write = originalErr;
		for (const observer of await Promise.all(observers)) if (observer.outcome === "started") await observer.stop();
		portList.ports = [];
		if (appData) rmSync(appData, { recursive: true, force: true });
		if (originalAidemdHome === undefined) delete process.env.AIDEMD_HOME;
		else process.env.AIDEMD_HOME = originalAidemdHome;
		if (originalEnvPort === undefined) delete process.env.AIDE_OBSERVER_PORT;
		else process.env.AIDE_OBSERVER_PORT = originalEnvPort;
		appData = undefined;
	});

	it(
		"serves in the foreground, printing the home link and exiting 0",
		async () => {
			const free = await findFreePort();
			portList.ports = [free];

			const running = start({ args: [], projectRoot: appData!, entryScript });
			await vi.waitFor(() => expect(stdout).toContain(`Observer running at http://127.0.0.1:${free}/?token=`), {
				timeout: TEST_TIMEOUT_MS,
			});
			expect(stderr).toBe("");

			process.emit("SIGINT");
			await expect(running).resolves.toBe(0);
		},
		TEST_TIMEOUT_MS,
	);

	it(
		"with --detach and an observer already running, prints its home link and launches nothing",
		async () => {
			const free = await findFreePort();
			portList.ports = [free];
			const earlier = await launchInProcess({ port: free });
			if (earlier.outcome !== "started") throw new Error(`expected a started observer, got ${earlier.outcome}`);

			await expect(start({ args: ["--detach"], projectRoot: appData!, entryScript })).resolves.toBe(0);

			expect(stdout.startsWith(`Observer already running at http://127.0.0.1:${free}/?token=`)).toBe(true);
			expect(stderr).toBe("");
			expect(launchMock).not.toHaveBeenCalled();
			expect(await findRunningObserver()).not.toBeNull();
		},
		TEST_TIMEOUT_MS,
	);

	it(
		"with --detach and nothing running, launches once and prints the home link",
		async () => {
			const free = await findFreePort();
			portList.ports = [free];
			launchMock.mockImplementation(() => {
				void launchInProcess({ port: free });
			});

			await expect(start({ args: ["--detach"], projectRoot: appData!, entryScript })).resolves.toBe(0);

			expect(launchMock).toHaveBeenCalledTimes(1);
			expect(stdout).toMatch(
				new RegExp(`^Observer running at http://127\\.0\\.0\\.1:${free}/\\?token=\\S+ \\(in the background\\)\\n$`),
			);
			expect(stderr).toBe("");
		},
		TEST_TIMEOUT_MS,
	);
});
