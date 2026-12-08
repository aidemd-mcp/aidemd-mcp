import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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

// The observer runs in this very process, so its pid is ours and never exits; the exit wait is the one thing faked.
vi.mock("@/observer/shared/awaitExit/index.js", () => ({ default: vi.fn(async () => true) }));

import startObserver from "@/observer/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import stop from "./index.js";

const TEST_TIMEOUT_MS = 8000;

/** A port that was free a moment ago: bound on 0, read, then released. */
async function findFreePort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", () => done()));
	const address = server.address();
	if (address === null || typeof address === "string") throw new Error("held server has no port");
	await new Promise<void>((done) => server.close(() => done()));
	return address.port;
}

describe("stop against an observer started in this process", () => {
	let appData: string;
	let stdout: string;
	let stderr: string;
	let originalOut: typeof process.stdout.write;
	let originalErr: typeof process.stderr.write;
	let originalAidemdHome: string | undefined;
	let originalEnvPort: string | undefined;

	beforeEach(() => {
		originalAidemdHome = process.env.AIDEMD_HOME;
		originalEnvPort = process.env.AIDE_OBSERVER_PORT;
		appData = mkdtempSync(join(tmpdir(), "aide-stop-appdata-"));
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

	afterEach(() => {
		process.stdout.write = originalOut;
		process.stderr.write = originalErr;
		portList.ports = [];
		rmSync(appData, { recursive: true, force: true });
		if (originalAidemdHome === undefined) delete process.env.AIDEMD_HOME;
		else process.env.AIDEMD_HOME = originalAidemdHome;
		if (originalEnvPort === undefined) delete process.env.AIDE_OBSERVER_PORT;
		else process.env.AIDE_OBSERVER_PORT = originalEnvPort;
	});

	it(
		"asks the observer to stop, settles its stopped promise, keeps observer.json and then reports not running",
		async () => {
			const port = await findFreePort();
			portList.ports = [port];
			const started = await startObserver({ port });
			if (started.outcome !== "started") throw new Error(`expected a started observer, got ${started.outcome}`);
			const { observerFile } = resolveRoot();
			expect(observerFile.startsWith(appData)).toBe(true);

			const code = await stop({ args: [] });

			await started.stopped;
			expect(code).toBe(0);
			expect(stdout).toContain(`Observer stopped: version ${started.observer.version} (process ${process.pid}) at http://127.0.0.1:${port}.`);
			expect(existsSync(observerFile)).toBe(true);
			expect(JSON.parse(readFileSync(observerFile, "utf-8")).port).toBe(port);

			stdout = "";
			await expect(stop({ args: [] })).resolves.toBe(0);
			expect(stdout).toBe("Observer not running.\n");
			expect(stderr).toBe("");
		},
		TEST_TIMEOUT_MS,
	);
});
