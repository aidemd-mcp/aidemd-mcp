import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The test owns the port list: the real list is never walked, so no real port (24680 included) is probed.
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

import startObserver from "@/observer/index.js";
import scan from "./index.js";

const TEST_TIMEOUT_MS = 8000;

describe("scan against an observer started in this process", () => {
	let appData: string;
	let plain: Server | undefined;
	let stdout: string;
	let originalOut: typeof process.stdout.write;
	let originalAidemdHome: string | undefined;
	let originalEnvPort: string | undefined;

	beforeEach(() => {
		originalAidemdHome = process.env.AIDEMD_HOME;
		originalEnvPort = process.env.AIDE_OBSERVER_PORT;
		appData = mkdtempSync(join(tmpdir(), "aide-scan-appdata-"));
		process.env.AIDEMD_HOME = join(appData, "aidemd");
		delete process.env.AIDE_OBSERVER_PORT;
		stdout = "";
		originalOut = process.stdout.write;
		process.stdout.write = ((chunk: string) => {
			stdout += chunk;
			return true;
		}) as typeof process.stdout.write;
	});

	afterEach(async () => {
		process.stdout.write = originalOut;
		if (plain) {
			plain.closeAllConnections();
			await new Promise<void>((done) => plain!.close(() => done()));
		}
		plain = undefined;
		portList.ports = [];
		rmSync(appData, { recursive: true, force: true });
		if (originalAidemdHome === undefined) delete process.env.AIDEMD_HOME;
		else process.env.AIDEMD_HOME = originalAidemdHome;
		if (originalEnvPort === undefined) delete process.env.AIDE_OBSERVER_PORT;
		else process.env.AIDE_OBSERVER_PORT = originalEnvPort;
	});

	it(
		"tells the recorded observer, a plain server and a free port apart",
		async () => {
			plain = createServer((_req, res) => res.end("hello"));
			await new Promise<void>((done) => plain!.listen(0, "127.0.0.1", () => done()));
			const plainPort = (plain.address() as { port: number }).port;

			const spare = createServer();
			await new Promise<void>((done) => spare.listen(0, "127.0.0.1", () => done()));
			const freePort = (spare.address() as { port: number }).port;
			await new Promise<void>((done) => spare.close(() => done()));

			const probe = createServer();
			await new Promise<void>((done) => probe.listen(0, "127.0.0.1", () => done()));
			const observerPort = (probe.address() as { port: number }).port;
			await new Promise<void>((done) => probe.close(() => done()));

			portList.ports = [observerPort, plainPort, freePort];
			const started = await startObserver({ port: observerPort });
			if (started.outcome !== "started") throw new Error(`expected a started observer, got ${started.outcome}`);

			try {
				await expect(scan({ args: [] })).resolves.toBe(0);
			} finally {
				await started.stop();
			}

			const lines = stdout.trim().split("\n");
			expect(lines[0]).toBe(`${observerPort}  observer ${started.observer.version}, process ${process.pid} (the recorded observer)`);
			expect(lines[1]).toBe(`${plainPort}  in use by another program`);
			expect(lines[2]).toBe(`${freePort}  free`);
		},
		TEST_TIMEOUT_MS,
	);
});
