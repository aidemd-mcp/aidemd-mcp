import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir, platform } from "node:os";
import type { GlobalInstall, ReadGlobalInstall } from "@/types/index.js";

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:os")>();
	return { ...actual, platform: vi.fn(actual.platform) };
});

import aidePackage from "../shared/aidePackage/index.js";
import wireMcp, { mcpEntry } from "./index.js";

const mockPlatform = platform as ReturnType<typeof vi.fn>;
const realPlatform = platform();

const globalEntry = { command: "aidemd-mcp", args: [] };

const INSTALLED: GlobalInstall = { state: "installed", entry: "/global/aidemd-mcp/dist/index.js" };
const MISSING: GlobalInstall = { state: "missing", root: "/global", installCommand: aidePackage.installCommand };
const UNCHECKED: GlobalInstall = { state: "unchecked", reason: "npm could not be run" };

let tempDir: string;
let mcpPath: string;
let readGlobalInstall: ReturnType<typeof vi.fn<ReadGlobalInstall>>;

/** A reader that answers with the given global install and counts its uses. */
function answerWith(globalInstall: GlobalInstall): void {
	readGlobalInstall.mockResolvedValue(globalInstall);
}

function run(): ReturnType<typeof wireMcp> {
	return wireMcp({ mcpConfigPath: mcpPath, readGlobalInstall });
}

beforeEach(async () => {
	vi.clearAllMocks();
	readGlobalInstall = vi.fn<ReadGlobalInstall>();
	answerWith(MISSING);
	tempDir = await mkdtemp(join(tmpdir(), "aide-wiremcp-"));
	mcpPath = join(tempDir, ".mcp.json");
});

afterEach(async () => {
	mockPlatform.mockReturnValue(realPlatform);
	await rm(tempDir, { recursive: true, force: true });
});

describe("mcpEntry", () => {
	it.each(["win32", "linux"])("is the bare global command with no path separators on %s", (os) => {
		mockPlatform.mockReturnValue(os);

		const entry = mcpEntry();

		expect(entry).toEqual(globalEntry);
		expect(entry.command).not.toMatch(/[\\/]/);
	});
});

describe("wireMcp would-create", () => {
	it.each(["win32", "linux"])("a cold run prescribes the global entry under key aide on %s", async (os) => {
		mockPlatform.mockReturnValue(os);

		const result = await run();

		expect(result.status).toBe("would-create");
		expect(result.category).toBe("mcp");
		expect(result.filePath).toBe(mcpPath);
		expect(result.prescription).toEqual({ key: "aide", entry: globalEntry });
	});

	it("a cold run carries globalPackage with state installed when the package is installed", async () => {
		answerWith(INSTALLED);

		const result = await run();

		expect(result.globalPackage).toEqual({ name: "@aidemd-mcp/aidemd-mcp", state: "installed" });
	});

	it("a cold run reports state missing with the install command when the package is not installed globally", async () => {
		const result = await run();

		expect(result.globalPackage).toEqual({ name: "@aidemd-mcp/aidemd-mcp", state: "missing", installCommand: "npm i -g @aidemd-mcp/aidemd-mcp" });
	});

	it("a config without an aide key prescribes the global entry with globalPackage", async () => {
		answerWith(INSTALLED);
		await writeFile(mcpPath, JSON.stringify({ mcpServers: { other: { command: "node", args: ["other.js"] } } }), "utf-8");

		const result = await run();

		expect(result.status).toBe("would-create");
		expect(result.prescription).toEqual({ key: "aide", entry: globalEntry });
		expect(result.globalPackage?.state).toBe("installed");
	});

	it("a malformed config returns configMalformed with the prescription and globalPackage", async () => {
		await writeFile(mcpPath, "not valid json {{{", "utf-8");

		const result = await run();

		expect(result.status).toBe("would-create");
		expect(result.configMalformed).toBe(true);
		expect(result.prescription).toEqual({ key: "aide", entry: globalEntry });
		expect(result.globalPackage?.state).toBe("missing");
	});
});

describe("wireMcp install-first instructions", () => {
	const installInstruction =
		"The aide server is not installed globally. Run `npm i -g @aidemd-mcp/aidemd-mcp` via Bash before merging this prescription. If the install fails, tell the user and do not merge the entry.";

	it("a cold run with the package missing carries the install instruction", async () => {
		const result = await run();

		expect(result.instructions).toBe(installInstruction);
	});

	it("a config without an aide key and the package missing carries the install instruction", async () => {
		await writeFile(mcpPath, JSON.stringify({ mcpServers: { other: { command: "node", args: ["other.js"] } } }), "utf-8");

		const result = await run();

		expect(result.instructions).toBe(installInstruction);
	});

	it("a cold run with the package installed has no instructions property", async () => {
		answerWith(INSTALLED);

		const result = await run();

		expect(result).not.toHaveProperty("instructions");
	});

	it("a cold run with the check unchecked carries the do-not-merge-yet text and no install command", async () => {
		answerWith(UNCHECKED);

		const result = await run();

		expect(result.globalPackage).toEqual({ name: aidePackage.name, state: "unchecked", reason: "npm could not be run" });
		expect(result.instructions).toContain("could not be checked (npm could not be run)");
		expect(result.instructions).toContain("Do not merge it now");
		expect(result.instructions).not.toContain("npm i");
	});

	it("a malformed config with the package missing has no instructions property", async () => {
		await writeFile(mcpPath, "not valid json {{{", "utf-8");

		const result = await run();

		expect(result).not.toHaveProperty("instructions");
	});

	it("an existing aide key has no instructions property", async () => {
		await writeFile(mcpPath, JSON.stringify({ mcpServers: { aide: globalEntry } }), "utf-8");

		const result = await run();

		expect(result).not.toHaveProperty("instructions");
	});
});

describe("wireMcp former package", () => {
	it.each(aidePackage.formerNames)(
		"hands out the force install, in globalPackage and in the instruction, when %s is installed and the package is not",
		async (formerName) => {
			answerWith({ state: "missing", root: "/global", installCommand: aidePackage.forceInstallCommand, formerName });

			const result = await run();

			expect(result.globalPackage).toEqual({
				name: aidePackage.name,
				state: "missing",
				installCommand: aidePackage.forceInstallCommand,
			});
			expect(result.instructions).toContain(`\`${aidePackage.forceInstallCommand}\``);
		},
	);

	it("hands out the force install for a malformed config too", async () => {
		answerWith({ state: "missing", root: "/global", installCommand: aidePackage.forceInstallCommand, formerName: aidePackage.formerNames[0] });
		await writeFile(mcpPath, "not valid json {{{", "utf-8");

		const result = await run();

		expect(result.globalPackage).toMatchObject({ state: "missing", installCommand: aidePackage.forceInstallCommand });
	});

	it("hands out the plain install when no former package is installed", async () => {
		const result = await run();

		expect(result.globalPackage).toMatchObject({ installCommand: aidePackage.installCommand });
		expect(result.instructions).toContain(`\`${aidePackage.installCommand}\``);
		expect(result.instructions).not.toContain("--force");
	});

	it("never shows root or formerName on the wire", async () => {
		answerWith({ state: "missing", root: "/global", installCommand: aidePackage.forceInstallCommand, formerName: aidePackage.formerNames[0] });

		const result = await run();

		expect(result.globalPackage).not.toHaveProperty("root");
		expect(result.globalPackage).not.toHaveProperty("formerName");
	});
});

describe("wireMcp exists", () => {
	it.each(["aide", "aidemd-mcp"])("an existing %s key returns exists without globalPackage and never reads the install answer", async (key) => {
		await writeFile(mcpPath, JSON.stringify({ mcpServers: { [key]: globalEntry } }), "utf-8");

		const result = await run();

		expect(result.status).toBe("exists");
		expect(result.prescription).toBeUndefined();
		expect(result.globalPackage).toBeUndefined();
		expect(readGlobalInstall).not.toHaveBeenCalled();
	});
});

describe("wireMcp side effects", () => {
	it("never writes to disk", async () => {
		await run();

		await expect(readFile(mcpPath, "utf-8")).rejects.toThrow();
	});
});
