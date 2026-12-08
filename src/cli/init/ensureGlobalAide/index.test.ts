import { describe, it, expect, vi, beforeEach } from "vitest";
import { join } from "node:path";

vi.mock("@/service/install/wireMcp/index.js", () => ({
	default: vi.fn(),
}));
vi.mock("../../shared/installGlobalPackage/index.js", () => ({
	default: vi.fn(),
}));
vi.mock("@/service/install/shared/inspectGlobalRoot/index.js", () => ({
	default: vi.fn(),
}));

import aidePackage from "@/service/install/shared/aidePackage/index.js";
import wireMcp from "@/service/install/wireMcp/index.js";
import inspectGlobalRoot from "@/service/install/shared/inspectGlobalRoot/index.js";
import installGlobalPackage from "../../shared/installGlobalPackage/index.js";
import ensureGlobalAide from "./index.js";
import type { GlobalInstall, InitStep, ReadGlobalInstall } from "@/types/index.js";

const mockWireMcp = vi.mocked(wireMcp);
const mockInstall = vi.mocked(installGlobalPackage);
const mockInspectGlobalRoot = vi.mocked(inspectGlobalRoot);

const CWD = "/project";
const ROOT = "/global/node_modules";
const NAME = aidePackage.name;
const COMMAND = aidePackage.command;
const INSTALL_COMMAND = aidePackage.installCommand;
const FORCE_INSTALL_COMMAND = aidePackage.forceInstallCommand;

const INSTALLED: GlobalInstall = { state: "installed", entry: "/global/node_modules/@aidemd-mcp/aidemd-mcp/dist/index.js" };
const MISSING: GlobalInstall = { state: "missing", root: ROOT, installCommand: INSTALL_COMMAND };
const UNCHECKED: GlobalInstall = { state: "unchecked", reason: "npm could not be run" };

let readGlobalInstall: ReturnType<typeof vi.fn<ReadGlobalInstall>>;

function makeStep(overrides: Partial<InitStep> = {}): InitStep {
	return {
		name: "MCP config (aide)",
		status: "would-create",
		category: "mcp",
		filePath: join(CWD, ".mcp.json"),
		globalPackage: { name: NAME, state: "missing", installCommand: INSTALL_COMMAND },
		...overrides,
	};
}

function run(write: (line: string) => void = () => {}): ReturnType<typeof ensureGlobalAide> {
	return ensureGlobalAide({ cwd: CWD, write, readGlobalInstall });
}

beforeEach(() => {
	vi.clearAllMocks();
	readGlobalInstall = vi.fn<ReadGlobalInstall>();
	readGlobalInstall.mockResolvedValue(MISSING);
});

describe("ensureGlobalAide", () => {
	it("plans the step against the project's .mcp.json with the run's reader", async () => {
		mockWireMcp.mockResolvedValue(makeStep({ status: "exists" }));

		await run();

		expect(mockWireMcp).toHaveBeenCalledWith({ mcpConfigPath: join(CWD, ".mcp.json"), readGlobalInstall });
	});

	it("an existing aide entry — resolves null, no install, no write line, the answer never read", async () => {
		mockWireMcp.mockResolvedValue(makeStep({ status: "exists", globalPackage: undefined }));
		const write = vi.fn();

		await expect(run(write)).resolves.toBeNull();

		expect(readGlobalInstall).not.toHaveBeenCalled();
		expect(mockInstall).not.toHaveBeenCalled();
		expect(write).not.toHaveBeenCalled();
	});

	it("a malformed .mcp.json — resolves null, no install, no write line", async () => {
		mockWireMcp.mockResolvedValue(makeStep({ configMalformed: true }));
		const write = vi.fn();

		await expect(run(write)).resolves.toBeNull();

		expect(readGlobalInstall).not.toHaveBeenCalled();
		expect(mockInstall).not.toHaveBeenCalled();
		expect(write).not.toHaveBeenCalled();
	});

	it("the package already installed — resolves null, no install, no write line", async () => {
		mockWireMcp.mockResolvedValue(makeStep({ globalPackage: { name: NAME, state: "installed" } }));
		readGlobalInstall.mockResolvedValue(INSTALLED);
		const write = vi.fn();

		await expect(run(write)).resolves.toBeNull();

		expect(mockInstall).not.toHaveBeenCalled();
		expect(write).not.toHaveBeenCalled();
	});

	it.each([...aidePackage.formerNames])("only %s installed — rejects with the refusal naming it and quoting the force install, no install, no write line", async (formerName) => {
		mockWireMcp.mockResolvedValue(makeStep());
		readGlobalInstall.mockResolvedValue({ state: "missing", root: ROOT, installCommand: FORCE_INSTALL_COMMAND, formerName });
		const write = vi.fn();

		const rejection = run(write);

		await expect(rejection).rejects.toThrow(
			`You still have ${formerName} installed globally. It owns the ${COMMAND} command, so npm would refuse to install ${NAME}. Nothing was written. Run \`${FORCE_INSTALL_COMMAND}\` (this keeps ${formerName} installed, so other projects keep working), then run init again.`,
		);
		await expect(rejection).rejects.not.toThrow("npm uninstall");
		expect(mockInstall).not.toHaveBeenCalled();
		expect(write).not.toHaveBeenCalled();
	});

	it("the package missing — writes one line naming the command, installs once, resolves with the re-read answer", async () => {
		mockWireMcp.mockResolvedValue(makeStep());
		mockInstall.mockResolvedValue(true);
		mockInspectGlobalRoot.mockResolvedValue(INSTALLED);
		const write = vi.fn();

		await expect(run(write)).resolves.toBe(INSTALLED);

		expect(readGlobalInstall).toHaveBeenCalledTimes(1);
		expect(write).toHaveBeenCalledTimes(1);
		expect(write).toHaveBeenCalledWith(`Installing ${NAME} globally: ${INSTALL_COMMAND}`);
		expect(mockInstall).toHaveBeenCalledTimes(1);
		expect(mockInstall).toHaveBeenCalledWith(INSTALL_COMMAND);
		expect(mockInspectGlobalRoot).toHaveBeenCalledWith({ root: ROOT });
		expect(mockInstall.mock.invocationCallOrder[0]).toBeLessThan(mockInspectGlobalRoot.mock.invocationCallOrder[0]);
	});

	it("the install fails — rejects with the exact message, after the write line, and never re-reads the folder", async () => {
		mockWireMcp.mockResolvedValue(makeStep());
		mockInstall.mockResolvedValue(false);
		const write = vi.fn();

		await expect(run(write)).rejects.toThrow(
			`${INSTALL_COMMAND} failed, so ${NAME} is not installed globally. Nothing was written. Fix the install (for example, npm permissions or network) and run init again.`,
		);

		expect(write).toHaveBeenCalledTimes(1);
		expect(write).toHaveBeenCalledWith(`Installing ${NAME} globally: ${INSTALL_COMMAND}`);
		expect(mockInspectGlobalRoot).not.toHaveBeenCalled();
	});

	it("the install fails without a former package — the message names no former package", async () => {
		mockWireMcp.mockResolvedValue(makeStep());
		mockInstall.mockResolvedValue(false);

		const error = await run().then(
			() => undefined,
			(thrown: Error) => thrown,
		);

		expect(error).toBeInstanceOf(Error);
		for (const formerName of aidePackage.formerNames) {
			// The current name extends a former one, so match the former name only where it is not the prefix of the current name.
			expect(error?.message).not.toMatch(new RegExp(`${formerName}(?!-mcp)`));
		}
	});
});

describe("ensureGlobalAide — the check could not run", () => {
	it("an absent entry — rejects with the could-not-check message, writes no install line and never installs", async () => {
		mockWireMcp.mockResolvedValue(makeStep({ globalPackage: { name: NAME, state: "unchecked", reason: "npm could not be run" } }));
		readGlobalInstall.mockResolvedValue(UNCHECKED);
		const write = vi.fn();

		const rejection = run(write);

		await expect(rejection).rejects.toThrow(
			`Whether ${NAME} is installed globally could not be checked (npm could not be run). Nothing was written. Make sure \`npm root -g\` works in this terminal, then run init again.`,
		);
		await expect(rejection).rejects.not.toThrow("npm i");
		expect(write).not.toHaveBeenCalled();
		expect(mockInstall).not.toHaveBeenCalled();
	});

	it("an existing entry — resolves null silently, the answer never read", async () => {
		mockWireMcp.mockResolvedValue(makeStep({ status: "exists", globalPackage: undefined }));
		readGlobalInstall.mockResolvedValue(UNCHECKED);
		const write = vi.fn();

		await expect(run(write)).resolves.toBeNull();

		expect(readGlobalInstall).not.toHaveBeenCalled();
		expect(write).not.toHaveBeenCalled();
		expect(mockInstall).not.toHaveBeenCalled();
	});
});
