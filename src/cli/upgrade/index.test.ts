import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

vi.mock("@/service/install/shared/resolveGlobalInstall/index.js", () => ({ default: vi.fn() }));
vi.mock("../shared/installGlobalPackage/index.js", () => ({ default: vi.fn() }));
vi.mock("./readInstalledVersion/index.js", () => ({ default: vi.fn() }));
vi.mock("@/observer/findRunningObserver/index.js", () => ({ default: vi.fn() }));
vi.mock("./switchInPlace/index.js", () => ({ default: vi.fn() }));

import findRunningObserver from "@/observer/findRunningObserver/index.js";
import resolveGlobalInstall from "@/service/install/shared/resolveGlobalInstall/index.js";
import installGlobalPackage from "../shared/installGlobalPackage/index.js";
import runUpgrade from "./index.js";
import readInstalledVersion from "./readInstalledVersion/index.js";
import switchInPlace from "./switchInPlace/index.js";

const resolveMock = vi.mocked(resolveGlobalInstall);
const installMock = vi.mocked(installGlobalPackage);
const readMock = vi.mocked(readInstalledVersion);
const findMock = vi.mocked(findRunningObserver);
const switchMock = vi.mocked(switchInPlace);

const NAME = "@aidemd-mcp/aidemd-mcp";
const installed = { state: "installed", entry: "/g/aidemd-mcp/dist/index.js" } as const;
const observer = { address: "http://127.0.0.1:24680", port: 24680, token: "t", pid: 4242, version: "0.26.0" };

describe("runUpgrade", () => {
	let out: string[];
	let err: string[];
	let killSpy: MockInstance<typeof process.kill>;
	const write = (line: string) => out.push(line);
	const writeError = (line: string) => err.push(line);
	const run = (args: string[]) => runUpgrade({ args, write, writeError });

	beforeEach(() => {
		vi.clearAllMocks();
		out = [];
		err = [];
		killSpy = vi.spyOn(process, "kill").mockImplementation(() => true);
		resolveMock.mockResolvedValue(installed);
		installMock.mockResolvedValue(true);
		readMock.mockResolvedValueOnce({ data: "0.26.0" }).mockResolvedValue({ data: "0.27.0" });
		findMock.mockResolvedValue(null);
		switchMock.mockResolvedValue(true);
	});

	afterEach(() => {
		expect(killSpy).not.toHaveBeenCalled();
		killSpy.mockRestore();
	});

	it("installs the latest and reports the version, switching nothing", async () => {
		await expect(run([])).resolves.toBe(0);
		expect(installMock).toHaveBeenCalledWith(`npm i -g ${NAME}@latest`);
		expect(out).toEqual([`Installing: npm i -g ${NAME}@latest`, `Installed ${NAME}@0.27.0 globally (was 0.26.0).`]);
		expect(switchMock).not.toHaveBeenCalled();
	});

	it("words an install of a version that was already installed and a first install", async () => {
		readMock.mockReset();
		readMock.mockResolvedValue({ data: "0.27.0" });
		await run([]);
		expect(out[1]).toBe(`Installed ${NAME}@0.27.0 globally (it was already installed).`);

		out = [];
		readMock.mockReset();
		readMock.mockResolvedValueOnce({ error: { code: "not-installed", message: "x" } }).mockResolvedValue({ data: "0.27.0" });
		await run([]);
		expect(out[1]).toBe(`Installed ${NAME}@0.27.0 globally.`);
	});

	it("warns, without switching, when an observer runs another version", async () => {
		findMock.mockResolvedValue(observer);
		await expect(run([])).resolves.toBe(0);
		expect(out.at(-1)).toBe(
			"The observer at http://127.0.0.1:24680 still runs version 0.26.0. Run aidemd-mcp observer stop, then aidemd-mcp observer start to switch it to 0.27.0.",
		);
		expect(switchMock).not.toHaveBeenCalled();
	});

	it("says nothing about an observer already on the installed version", async () => {
		findMock.mockResolvedValue({ ...observer, version: "0.27.0" });
		await run([]);
		expect(out).toHaveLength(2);
	});

	it("reads the observer only after the install has finished", async () => {
		await run([]);
		expect(installMock.mock.invocationCallOrder[0]!).toBeLessThan(findMock.mock.invocationCallOrder[0]!);
	});

	describe("--in-place", () => {
		beforeEach(() => {
			findMock.mockResolvedValue(observer);
		});

		it("switches through the fresh global entry and returns 0 when it finishes", async () => {
			await expect(run(["--in-place"])).resolves.toBe(0);
			expect(switchMock).toHaveBeenCalledWith({ entry: installed.entry, after: "0.27.0", write, writeError });
			expect(findMock).toHaveBeenCalledTimes(1);
		});

		it("starts nothing, and stops nothing, when no observer is running", async () => {
			findMock.mockResolvedValue(null);
			await expect(run(["--in-place"])).resolves.toBe(0);
			expect(switchMock).not.toHaveBeenCalled();
			expect(resolveMock).toHaveBeenCalledTimes(1);
			expect(killSpy).not.toHaveBeenCalled();
			expect(err).toEqual([]);
		});

		it("returns 1 when the switch did not finish", async () => {
			switchMock.mockResolvedValue(false);
			await expect(run(["--in-place"])).resolves.toBe(1);
		});

		it("reports a missing entry and returns 1", async () => {
			resolveMock.mockResolvedValueOnce(installed).mockResolvedValueOnce({ state: "missing", root: "/g", installCommand: "x" });
			await expect(run(["--in-place"])).resolves.toBe(1);
			expect(err).toEqual(["Observer not switched: the new install's command could not be found (the global install was not found)."]);
			expect(switchMock).not.toHaveBeenCalled();
		});

		it("reports the reason when the fresh check could not run", async () => {
			resolveMock.mockResolvedValueOnce(installed).mockResolvedValueOnce({ state: "unchecked", reason: "npm timed out" });
			await run(["--in-place"]);
			expect(err[0]).toContain("(npm timed out)");
		});
	});

	it("stops at a failed install, leaving the observer alone, with or without --in-place", async () => {
		installMock.mockResolvedValue(false);
		for (const args of [[], ["--in-place"]]) {
			err = [];
			await expect(run(args)).resolves.toBe(1);
			expect(err).toEqual([
				`npm i -g ${NAME}@latest failed, so ${NAME} was not upgraded; npm's output above says why. The observer and every project were left as they were.`,
			]);
		}
		expect(findMock).not.toHaveBeenCalled();
		expect(switchMock).not.toHaveBeenCalled();
	});

	it("installs nothing when the global check could not run", async () => {
		resolveMock.mockResolvedValue({ state: "unchecked", reason: "npm could not be run" });
		await expect(run([])).resolves.toBe(1);
		expect(installMock).not.toHaveBeenCalled();
		expect(err).toEqual([
			`Whether ${NAME} is installed globally could not be checked (npm could not be run). Nothing was installed. Make sure npm root -g works in this terminal, then run upgrade again.`,
		]);
	});

	it("forces the install and says so when a former package owns the command", async () => {
		resolveMock.mockResolvedValue({ state: "missing", root: "/g", installCommand: "x", formerName: "@aidemd-mcp/server" });
		await run([]);
		expect(installMock).toHaveBeenCalledWith(`npm i -g --force ${NAME}@latest`);
		expect(out[0]).toBe("@aidemd-mcp/server still owns the aidemd-mcp command, so this installs with --force and leaves @aidemd-mcp/server installed.");
	});

	it("fails without a success line or an observer read when the version cannot be read back", async () => {
		readMock.mockReset();
		readMock.mockResolvedValueOnce({ data: "0.26.0" }).mockResolvedValueOnce({ error: { code: "unreadable", message: "npm's listing was not JSON" } });
		await expect(run([])).resolves.toBe(1);
		expect(err).toEqual([
			`npm i -g ${NAME}@latest finished, but the installed version could not be read (npm's listing was not JSON). Run npm ls -g ${NAME} to check it.`,
		]);
		expect(out.join("\n")).not.toContain("Installed ");
		expect(findMock).not.toHaveBeenCalled();
	});

	it("fails when npm installed a version other than the requested one", async () => {
		readMock.mockReset();
		readMock.mockResolvedValue({ data: "0.26.0" });
		await expect(run(["--to", "0.27.0"])).resolves.toBe(1);
		expect(err).toEqual([`npm installed ${NAME}@0.26.0, not the requested 0.27.0.`]);
		expect(installMock).toHaveBeenCalledWith(`npm i -g ${NAME}@0.27.0`);
	});

	it("exits 2 for a bad --to without installing", async () => {
		const original = process.stderr.write;
		let stderr = "";
		process.stderr.write = ((chunk: string) => ((stderr += chunk), true)) as typeof process.stderr.write;
		try {
			await expect(run(["--to", "bad"])).resolves.toBe(2);
		} finally {
			process.stderr.write = original;
		}
		expect(stderr).toContain("Error: --to takes a version such as 0.27.0, or latest.");
		expect(resolveMock).not.toHaveBeenCalled();
		expect(installMock).not.toHaveBeenCalled();
	});
});
