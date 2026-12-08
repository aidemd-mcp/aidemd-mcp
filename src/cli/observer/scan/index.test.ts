import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/observer/readLastRecord/index.js", () => ({ default: vi.fn() }));
vi.mock("./listScanPorts/index.js", () => ({ default: vi.fn() }));
vi.mock("./probePort/index.js", () => ({ default: vi.fn() }));

import readLastRecord from "@/observer/readLastRecord/index.js";
import scan from "./index.js";
import listScanPorts from "./listScanPorts/index.js";
import probePort from "./probePort/index.js";

const readMock = vi.mocked(readLastRecord);
const listMock = vi.mocked(listScanPorts);
const probeMock = vi.mocked(probePort);

const record = { address: "http://127.0.0.1:24681", token: "secret-token", pid: 4242, version: "0.27.0", port: 24681 };

describe("scan", () => {
	let stdout: string;
	let stderr: string;
	let originalOut: typeof process.stdout.write;
	let originalErr: typeof process.stderr.write;

	beforeEach(() => {
		vi.clearAllMocks();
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
	});

	it("prints one line per port in list order, marks the recorded observer, passes the record's token and exits 0", async () => {
		readMock.mockResolvedValue(record);
		listMock.mockReturnValue({ ports: [24680, 24681, 24682], note: null });
		probeMock.mockImplementation(async ({ port }) => {
			if (port === 24680) return { kind: "free" };
			if (port === 24681) return { kind: "observer", version: "0.27.0", pid: 4242 };
			return { kind: "other" };
		});

		await expect(scan({ args: [] })).resolves.toBe(0);

		expect(stdout).toBe(
			"24680  free\n24681  observer 0.27.0, process 4242 (the recorded observer)\n24682  in use by another program\n",
		);
		expect(probeMock).toHaveBeenCalledWith({ port: 24681, token: "secret-token" });
		expect(stdout).not.toContain("secret-token");
	});

	it("does not mark an observer whose process is not the record's", async () => {
		readMock.mockResolvedValue(record);
		listMock.mockReturnValue({ ports: [24681], note: null });
		probeMock.mockResolvedValue({ kind: "observer", version: "0.27.0", pid: 9999 });
		await scan({ args: [] });
		expect(stdout).toBe("24681  observer 0.27.0, process 9999\n");
	});

	it("marks an observer that gave no pid on the record's port", async () => {
		readMock.mockResolvedValue(record);
		listMock.mockReturnValue({ ports: [24681], note: null });
		probeMock.mockResolvedValue({ kind: "observer", version: "0.20.0", pid: null });
		await scan({ args: [] });
		expect(stdout).toBe("24681  observer 0.20.0, process unknown (the recorded observer)\n");
	});

	it("takes the port from the record's address when an older record has no port", async () => {
		const { port: _port, ...older } = record;
		readMock.mockResolvedValue(older);
		listMock.mockReturnValue({ ports: [24681], note: null });
		probeMock.mockResolvedValue({ kind: "observer", version: "0.20.0", pid: 4242 });
		await scan({ args: [] });
		expect(stdout).toContain("(the recorded observer)");
	});

	it("probes with no token and marks nothing when there is no record", async () => {
		readMock.mockResolvedValue(null);
		listMock.mockReturnValue({ ports: [24680], note: null });
		probeMock.mockResolvedValue({ kind: "observer", version: "0.27.0", pid: 1 });
		await scan({ args: [] });
		expect(probeMock).toHaveBeenCalledWith({ port: 24680, token: null });
		expect(stdout).toBe("24680  observer 0.27.0, process 1\n");
	});

	it("prints the note from listScanPorts after the lines", async () => {
		readMock.mockResolvedValue(null);
		listMock.mockReturnValue({ ports: [24680], note: "AIDE_OBSERVER_PORT is set to an unusable value (x); scanned the list only." });
		probeMock.mockResolvedValue({ kind: "free" });
		await scan({ args: [] });
		expect(stdout).toBe(
			"24680  free\nAIDE_OBSERVER_PORT is set to an unusable value (x); scanned the list only.\n",
		);
	});

	it("exits 2 with usage on stderr for an argument, probing nothing", async () => {
		await expect(scan({ args: ["--all"] })).resolves.toBe(2);
		expect(stderr).toContain('Error: Unknown argument "--all".');
		expect(probeMock).not.toHaveBeenCalled();
	});

	it("prints usage on stdout and exits 2 for --help", async () => {
		await expect(scan({ args: ["--help"] })).resolves.toBe(2);
		expect(stdout).toContain("Usage: ");
	});
});
