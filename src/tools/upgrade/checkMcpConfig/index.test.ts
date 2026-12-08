import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Mock } from "vitest";
import type { GlobalInstall, ReadGlobalInstall } from "@/types/index.js";

vi.mock("node:fs/promises", () => ({
	readFile: vi.fn(),
}));

import { readFile } from "node:fs/promises";
import checkMcpConfig from "./index.js";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import { mcpEntry } from "@/service/install/wireMcp/index.js";

const mockReadFile = readFile as Mock;
const readGlobalInstall = vi.fn<ReadGlobalInstall>();

const INSTALLED: GlobalInstall = { state: "installed", entry: "/global/aidemd-mcp/dist/index.js" };
const MISSING: GlobalInstall = { state: "missing", root: "/global", installCommand: aidePackage.installCommand };
const UNCHECKED: GlobalInstall = { state: "unchecked", reason: "npm could not be run" };

/** The missing answer with a former AIDE package in the way: the force install command. */
function missingWithFormer(formerName: string): GlobalInstall {
	return { state: "missing", root: "/global", installCommand: aidePackage.forceInstallCommand, formerName };
}

/** Sets the one global-install answer the shared reader gives this call. */
function answer(globalInstall: GlobalInstall): void {
	readGlobalInstall.mockResolvedValue(globalInstall);
}

function run(targetVersion?: string): ReturnType<typeof checkMcpConfig> {
	return checkMcpConfig({ mcpConfigPath: MCP_PATH, targetVersion, readGlobalInstall });
}

const MCP_PATH = "/project/.mcp.json";
const GLOBAL_ENTRY = mcpEntry();
const PATH_TIP =
	"The aide entry launches the global install by absolute path. A bare `aidemd-mcp` command is more portable if `.mcp.json` is committed.";
const LEGACY_KEY_PIN =
	"The aide entry is under the `aidemd-mcp` key, whose version pin this tool does not move. Call aide_upgrade without targetVersion to switch it to the global `aidemd-mcp` command instead.";
const PKG = aidePackage.name;

function globalPackage(installed: boolean) {
	return installed
		? { name: PKG, state: "installed" as const }
		: { name: PKG, state: "missing" as const, installCommand: aidePackage.installCommand };
}

function configWith(entry: { command: unknown; args: unknown }, key = "aide"): string {
	return JSON.stringify({ mcpServers: { [key]: entry } }, null, 2) + "\n";
}

function enoent(): NodeJS.ErrnoException {
	const err = new Error("ENOENT: no such file or directory") as NodeJS.ErrnoException;
	err.code = "ENOENT";
	return err;
}

beforeEach(() => {
	vi.resetAllMocks();
	answer(MISSING);
});

describe("checkMcpConfig", () => {
	describe("file does not exist", () => {
		beforeEach(() => {
			mockReadFile.mockRejectedValue(enoent());
		});

		it("returns status 'missing' with category 'mcp' and the filePath", async () => {
			const result = await run();
			expect(result.status).toBe("missing");
			expect(result.category).toBe("mcp");
			expect(result.filePath).toBe(MCP_PATH);
		});

		it("prescribes the global entry under the 'aide' key", async () => {
			const result = await run();
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.globalSwitch).toBeUndefined();
		});

		it.each([true, false])("reports globalPackage for installed %s", async (installed) => {
			answer(installed ? INSTALLED : MISSING);
			const result = await run();
			expect(result.globalPackage).toEqual(globalPackage(installed));
		});
	});

	describe("file exists but is malformed JSON", () => {
		beforeEach(() => {
			mockReadFile.mockResolvedValue("{ this is not json }");
		});

		it("returns status 'malformed' with no prescription, canonicalContent or global-install read", async () => {
			const result = await run();
			expect(result.status).toBe("malformed");
			expect(result.prescription).toBeUndefined();
			expect(result.canonicalContent).toBeUndefined();
			expect(readGlobalInstall).not.toHaveBeenCalled();
		});
	});

	describe("file exists with no aide entry", () => {
		it.each([
			["other server only", JSON.stringify({ mcpServers: { other: { command: "node", args: ["other.js"] } } })],
			["empty mcpServers", JSON.stringify({ mcpServers: {} })],
			["no mcpServers", JSON.stringify({})],
			["non-object aide entry", JSON.stringify({ mcpServers: { aide: "nope" } })],
		])("%s differs with a global prescription and globalPackage", async (_label, content) => {
			answer(INSTALLED);
			mockReadFile.mockResolvedValue(content);
			const result = await run();
			expect(result.status).toBe("differs");
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.globalPackage).toEqual(globalPackage(true));
			expect(result.globalSwitch).toBeUndefined();
		});
	});

	describe("install-first instructions", () => {
		const INSTALL_FIRST = `The aide server is not installed globally. Run \`${aidePackage.installCommand}\` via Bash before merging this prescription. If the install fails, tell the user and do not merge the entry.`;

		const prescribed = [
			["missing file", "missing"],
			["config with no aide key", "differs"],
		] as const;

		function stage(label: string): void {
			if (label === "missing file") mockReadFile.mockRejectedValue(enoent());
			else mockReadFile.mockResolvedValue(JSON.stringify({ mcpServers: {} }));
		}

		it.each(prescribed)("%s tells the agent to install first when the package is missing", async (label, status) => {
			answer(MISSING);
			stage(label);
			const result = await run();
			expect(result.status).toBe(status);
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.instructions).toBe(INSTALL_FIRST);
		});

		it.each(prescribed)("%s carries no instructions when the package is installed", async (label, status) => {
			answer(INSTALLED);
			stage(label);
			const result = await run();
			expect(result.status).toBe(status);
			expect(result).not.toHaveProperty("instructions");
		});

		it("gives a non-canonical aidemd-mcp prescription no install instruction", async () => {
			answer(MISSING);
			mockReadFile.mockResolvedValue(configWith({ command: "aidemd-mcp", args: ["--root", "x"] }));
			const result = await run();
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result).not.toHaveProperty("instructions");
		});

		it("gives an npx globalSwitch no install instruction", async () => {
			answer(MISSING);
			mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", PKG] }));
			const result = await run();
			expect(result.globalSwitch).toBeDefined();
			expect(result).not.toHaveProperty("instructions");
		});
	});

	describe("a former package owns the aidemd-mcp bin", () => {
		const FORCE = "npm i -g --force @aidemd-mcp/aidemd-mcp";
		const FORCE_FIRST = `The aide server is not installed globally. Run \`${FORCE}\` via Bash before merging this prescription. If the install fails, tell the user and do not merge the entry.`;

		it.each(["@aidemd-mcp/aidemd", "@aidemd-mcp/server"])(
			"missing file hands out the force command when %s is installed",
			async (former) => {
				answer(missingWithFormer(former));
				mockReadFile.mockRejectedValue(enoent());
				const result = await run();
				expect(result.globalPackage).toMatchObject({ installCommand: FORCE });
				expect(aidePackage.forceInstallCommand).toBe(FORCE);
				expect(result.instructions).toBe(FORCE_FIRST);
			},
		);

		it("absent entry hands out the force command and quotes it in the instructions", async () => {
			answer(missingWithFormer("@aidemd-mcp/aidemd"));
			mockReadFile.mockResolvedValue(JSON.stringify({ mcpServers: {} }));
			const result = await run();
			expect(result.globalPackage).toMatchObject({ installCommand: FORCE });
			expect(result.instructions).toBe(FORCE_FIRST);
		});

		it.each(["@aidemd-mcp/aidemd", "@aidemd-mcp/server"])(
			"npx entry without a target hands out the force command when %s is installed",
			async (former) => {
				answer(missingWithFormer(former));
				mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", former] }));
				const result = await run();
				expect(result.globalSwitch).toEqual({
					key: "aide",
					name: aidePackage.name,
					state: "missing",
					installCommand: FORCE,
				});
			},
		);

		it("shows no install command when the current package is installed", async () => {
			answer(INSTALLED);
			mockReadFile.mockRejectedValue(enoent());
			const result = await run();
			expect(result.globalPackage).toEqual(globalPackage(true));
		});
	});

	describe("npx entries are drift toward the global form", () => {
		const spec = `${PKG}@0.0.1`;
		const forms: Array<[string, string[]]> = [
			["pinned old", ["-y", spec]],
			["unpinned", ["-y", PKG]],
			["@latest", ["-y", `${PKG}@latest`]],
			["without -y", [spec]],
		];
		const entries = forms.flatMap(([label, args]) => [
			[`POSIX ${label}`, { command: "npx", args }] as const,
			[`cmd /c ${label}`, { command: "cmd", args: ["/c", "npx", ...args] }] as const,
		]);

		it.each(entries)("%s under 'aide' reports a globalSwitch and no prescription", async (_label, entry) => {
			answer(INSTALLED);
			mockReadFile.mockResolvedValue(configWith(entry));
			const result = await run();
			expect(result.status).toBe("differs");
			expect(result.globalSwitch).toEqual({ key: "aide", ...globalPackage(true) });
			expect(result.prescription).toBeUndefined();
			expect(result.pinMove).toBeUndefined();
		});

		it.each(entries)("%s under 'aidemd-mcp' reports globalSwitch.key 'aidemd-mcp'", async (_label, entry) => {
			mockReadFile.mockResolvedValue(configWith(entry, "aidemd-mcp"));
			const result = await run();
			expect(result.status).toBe("differs");
			expect(result.globalSwitch?.key).toBe("aidemd-mcp");
			expect(result.prescription).toBeUndefined();
		});

		it("reports a globalSwitch for a former-name npx entry and no pinMove", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", "@aidemd-mcp/server@0.20.6"] }));
			const result = await run();
			expect(result.status).toBe("differs");
			expect(result.globalSwitch).toEqual({
				key: "aide",
				name: aidePackage.name,
				state: "missing",
				installCommand: aidePackage.installCommand,
			});
			expect(result.pinMove).toBeUndefined();
		});

		it.each([true, false])("globalSwitch.state mirrors the global-install answer (installed %s)", async (installed) => {
			answer(installed ? INSTALLED : MISSING);
			mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", spec] }));
			const result = await run();
			expect(result.globalSwitch).toEqual({ key: "aide", ...globalPackage(installed) });
		});

		it("prefers the 'aide' key when both keys exist", async () => {
			mockReadFile.mockResolvedValue(
				JSON.stringify({
					mcpServers: {
						"aidemd-mcp": GLOBAL_ENTRY,
						aide: { command: "npx", args: ["-y", spec] },
					},
				}),
			);
			const result = await run();
			expect(result.globalSwitch?.key).toBe("aide");
		});
	});

	describe("global aidemd-mcp entries", () => {
		it.each(["aide", "aidemd-mcp"])("a canonical entry under '%s' matches without reading the global install", async (key) => {
			mockReadFile.mockResolvedValue(configWith(GLOBAL_ENTRY, key));
			const result = await run();
			expect(result.status).toBe("matches");
			expect(result.prescription).toBeUndefined();
			expect(result.globalSwitch).toBeUndefined();
			expect(result.tip).toBeUndefined();
			expect(readGlobalInstall).not.toHaveBeenCalled();
		});

		it("matches an absolute-path cmd shim and carries the tip", async () => {
			mockReadFile.mockResolvedValue(
				configWith({
					command: "cmd",
					args: ["/c", "C:\\Users\\x\\AppData\\Roaming\\npm\\aidemd-mcp.cmd"],
				}),
			);
			const result = await run();
			expect(result.status).toBe("matches");
			expect(result.prescription).toBeUndefined();
			expect(result.tip).toBe(PATH_TIP);
		});

		it("matches a POSIX absolute path and carries the tip", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "/usr/local/bin/aidemd-mcp", args: [] }));
			const result = await run();
			expect(result.status).toBe("matches");
			expect(result.tip).toBe(PATH_TIP);
		});

		it("differs with extra args, prescribing global", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "aidemd-mcp", args: ["--root", "x"] }));
			const result = await run();
			expect(result.status).toBe("differs");
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.globalSwitch).toBeUndefined();
		});
	});

	describe("custom entries are left alone", () => {
		it.each([
			["dev form", { command: "node", args: ["dist/index.js"] }],
			["random command", { command: "my-wrapper", args: ["--serve"] }],
			["cmd /c wrapper of something else", { command: "cmd", args: ["/c", "run-aide.bat"] }],
			["malformed command", { command: 42, args: [] }],
		])("%s matches with no prescription and no tip", async (_label, entry) => {
			mockReadFile.mockResolvedValue(configWith(entry));
			const result = await run();
			expect(result.status).toBe("matches");
			expect(result.prescription).toBeUndefined();
			expect(result.globalSwitch).toBeUndefined();
			expect(result.tip).toBeUndefined();
			expect(readGlobalInstall).not.toHaveBeenCalled();
		});
	});

	describe("the brain entry is never judged", () => {
		const LEGACY_BRAIN = {
			command: "cmd",
			args: ["/c", "npx", "@bitbonsai/mcpvault", "C:\\vault"],
		};
		const GLOBAL_BRAIN = { command: "mcpvault", args: ["C:\\vault"] };

		function configWithBrain(aide: { command: unknown; args: unknown }, brain: { command: unknown; args: unknown }): string {
			return JSON.stringify({ mcpServers: { aide, brain } }, null, 2) + "\n";
		}

		it("matches with no prescription when a legacy brain launcher sits next to the global aide entry", async () => {
			mockReadFile.mockResolvedValue(configWithBrain(GLOBAL_ENTRY, LEGACY_BRAIN));
			const result = await run();
			expect(result.status).toBe("matches");
			expect(result.prescription).toBeUndefined();
		});

		it("switches the aide key, never brain, when the aide entry is npx", async () => {
			mockReadFile.mockResolvedValue(configWithBrain({ command: "npx", args: ["-y", PKG] }, LEGACY_BRAIN));
			const result = await run();
			expect(result.status).toBe("differs");
			expect(result.globalSwitch?.key).toBe("aide");
			expect(result.prescription).toBeUndefined();
		});

		it("matches with no prescription for a global mcpvault brain entry next to a global aide entry", async () => {
			mockReadFile.mockResolvedValue(configWithBrain(GLOBAL_ENTRY, GLOBAL_BRAIN));
			const result = await run();
			expect(result.status).toBe("matches");
			expect(result.prescription).toBeUndefined();
		});
	});

	describe("with a target version", () => {
		const TARGET = "9.9.9";
		const UNLOCATABLE =
			"The aide entry runs npx in a form whose version pin cannot be located (another package, or a -p/--package flag), so it cannot be moved to 9.9.9. Leave the entry as it is and tell the user.";

		const wrap = (args: string[]) => ({ command: "cmd", args: ["/c", "npx", ...args] });
		const forms = (args: string[]) => [
			["direct", { command: "npx", args }],
			["cmd-wrapped", wrap(args)],
		] as const;

		describe("npx entries behind the target", () => {
			it.each([
				["-y pinned old", ["-y", `${PKG}@0.0.1`], "0.0.1"],
				["-y bare", ["-y", PKG], null],
				["-y latest", ["-y", `${PKG}@latest`], "latest"],
				["no -y", [`${PKG}@0.0.1`], "0.0.1"],
			])("%s reports a pinMove and no prescription or globalSwitch", async (_label, args, from) => {
				for (const [, entry] of forms(args)) {
					mockReadFile.mockResolvedValue(configWith(entry));
					const result = await run(TARGET);
					expect(result.status).toBe("differs");
					expect(result.pinMove).toEqual({ from, to: TARGET });
					expect(result.prescription).toBeUndefined();
					expect(result.globalSwitch).toBeUndefined();
				}
			});
		});

		describe("npx entries pinned at the target", () => {
			it.each([
				["with -y", ["-y", `${PKG}@${TARGET}`]],
				["without -y", [`${PKG}@${TARGET}`]],
			])("%s matches with no pinMove", async (_label, args) => {
				for (const [, entry] of forms(args)) {
					mockReadFile.mockResolvedValue(configWith(entry));
					const result = await run(TARGET);
					expect(result.status).toBe("matches");
					expect(result.pinMove).toBeUndefined();
					expect(result.prescription).toBeUndefined();
				}
			});
		});

		describe("npx entries that launch a former package name", () => {
			const FORMER_NAMES = ["@aidemd-mcp/server", "@aidemd-mcp/aidemd"];
			const formerCases = FORMER_NAMES.flatMap((former) => {
				const cases: Array<[string, string, string, string | null]> = [
					[former, "pinned behind the target", `${former}@0.0.1`, "0.0.1"],
					[former, "pinned at the target", `${former}@${TARGET}`, TARGET],
					[former, "pinned ahead of the target", `${former}@99.0.0`, "99.0.0"],
					[former, "bare", former, null],
					[former, "latest", `${former}@latest`, "latest"],
				];
				return cases;
			});

			it.each(formerCases)(
				"%s %s moves to the current name with a tip",
				async (former, _label, spec, from) => {
					for (const [, entry] of forms(["-y", spec])) {
						mockReadFile.mockResolvedValue(configWith(entry));
						const result = await run(TARGET);
						expect(result.status).toBe("differs");
						expect(result.pinMove).toEqual({ from, to: TARGET });
						expect(result.tip).toBe(
							`The aide entry launches ${former}, a former name of this package; moving the pin also points it at ${PKG}.`,
						);
						expect(result.prescription).toBeUndefined();
						expect(result.globalSwitch).toBeUndefined();
						expect(result.instructions).toBeUndefined();
					}
				},
			);

			it.each(FORMER_NAMES)("%s without -y also moves to the current name", async (former) => {
				mockReadFile.mockResolvedValue(configWith({ command: "npx", args: [`${former}@0.0.1`] }));
				const result = await run(TARGET);
				expect(result.status).toBe("differs");
				expect(result.pinMove).toEqual({ from: "0.0.1", to: TARGET });
			});

			it.each(FORMER_NAMES)("%s without a targetVersion reports a globalSwitch for the current name", async (former) => {
				for (const args of [["-y", former], ["-y", `${former}@0.20.6`]]) {
					mockReadFile.mockResolvedValue(configWith({ command: "npx", args }));
					const result = await run();
					expect(result.status).toBe("differs");
					expect(result.globalSwitch?.name).toBe(PKG);
					expect(result.pinMove).toBeUndefined();
				}
			});

			it("no result string spells the pin of the old package", async () => {
				for (const former of FORMER_NAMES) {
					mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", `${former}@0.0.1`] }));
					const result = await run(TARGET);
					// "@aidemd-mcp/aidemd" is a string prefix of the current name, so the boundary is the "@" of a version pin.
					expect(JSON.stringify(result)).not.toContain("@aidemd-mcp/aidemd@");
				}
			});
		});

		it("matches a pin ahead of the target and does not move it", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", `${PKG}@99.0.0`] }));
			const result = await run(TARGET);
			expect(result.status).toBe("matches");
			expect(result.pinMove).toBeUndefined();
		});

		it.each([
			["another package", ["-y", "aidemd-mcp"]],
			["a -p flag", ["-p", `${PKG}@0.0.1`, "aidemd-mcp"]],
		])("reports instructions for an unlocatable pin (%s)", async (_label, args) => {
			mockReadFile.mockResolvedValue(configWith({ command: "npx", args }));
			const result = await run(TARGET);
			expect(result.status).toBe("differs");
			expect(result.instructions).toBe(UNLOCATABLE);
			expect(result.prescription).toBeUndefined();
			expect(result.pinMove).toBeUndefined();
		});

		it("matches a bare global entry with no pinMove", async () => {
			mockReadFile.mockResolvedValue(configWith(GLOBAL_ENTRY));
			const result = await run(TARGET);
			expect(result.status).toBe("matches");
			expect(result.pinMove).toBeUndefined();
			expect(result.tip).toBeUndefined();
		});

		it("carries the tip on an absolute-path cmd shim and reports no pinMove", async () => {
			mockReadFile.mockResolvedValue(
				configWith({ command: "cmd", args: ["/c", "C:\\Users\\x\\AppData\\Roaming\\npm\\aidemd-mcp.cmd"] }),
			);
			const result = await run(TARGET);
			expect(result.status).toBe("matches");
			expect(result.tip).toBe(PATH_TIP);
			expect(result.pinMove).toBeUndefined();
		});

		it("differs prescribing global for aidemd-mcp with extra args", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "aidemd-mcp", args: ["--root", "x"] }));
			const result = await run(TARGET);
			expect(result.status).toBe("differs");
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.pinMove).toBeUndefined();
		});

		it("matches a custom entry with no pinMove", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "node", args: ["dist/index.js"] }));
			const result = await run(TARGET);
			expect(result.status).toBe("matches");
			expect(result.pinMove).toBeUndefined();
		});

		it("keeps the global prescription when the file is missing", async () => {
			mockReadFile.mockRejectedValue(enoent());
			const result = await run(TARGET);
			expect(result.status).toBe("missing");
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.globalPackage).toEqual(globalPackage(false));
			expect(result.pinMove).toBeUndefined();
		});

		it("keeps the global prescription when the aide entry is missing", async () => {
			mockReadFile.mockResolvedValue(JSON.stringify({ mcpServers: {} }));
			const result = await run(TARGET);
			expect(result.status).toBe("differs");
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.pinMove).toBeUndefined();
		});

		it("reports LEGACY_KEY_PIN for an npx entry under the aidemd-mcp key, with no pinMove", async () => {
			mockReadFile.mockResolvedValue(
				configWith({ command: "npx", args: ["-y", `${PKG}@0.0.1`] }, "aidemd-mcp"),
			);
			const result = await run(TARGET);
			expect(result.status).toBe("differs");
			expect(result.instructions).toBe(LEGACY_KEY_PIN);
			expect(result.pinMove).toBeUndefined();
			expect(result.prescription).toBeUndefined();
			expect(result.globalSwitch).toBeUndefined();
		});

		it("does not read the global install for an npx entry with a target", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", `${PKG}@0.0.1`] }));
			await run(TARGET);
			expect(readGlobalInstall).not.toHaveBeenCalled();
		});

		it("never writes to disk", async () => {
			mockReadFile.mockResolvedValue(configWith(GLOBAL_ENTRY));
			await run(TARGET);
			expect(mockReadFile).toHaveBeenCalledOnce();
		});
	});

	describe("no filesystem writes occur", () => {
		it("never writes to disk", async () => {
			mockReadFile.mockResolvedValue(configWith(GLOBAL_ENTRY));
			await run();
			// readFile was called once; module does not import writeFile
			expect(mockReadFile).toHaveBeenCalledOnce();
		});
	});

	describe("the global-install check could not run (unchecked)", () => {
		const UNCHECKED_PACKAGE = { name: PKG, state: "unchecked", reason: "npm could not be run" };
		const DO_NOT_MERGE =
			"Whether the aide server is installed globally could not be checked (npm could not be run), so this entry may name a command this machine lacks. Do not merge it now: tell the user, and merge it only after a later call reports the package installed.";
		const NOT_OFFERED =
			"Whether the aide server is installed globally could not be checked (npm could not be run), so the switch to the global command is not offered now. Leave the entry as it is and tell the user; a later aide_upgrade checks again.";

		beforeEach(() => {
			answer(UNCHECKED);
		});

		it.each([
			["missing file", "missing"],
			["config with no aide key", "differs"],
		] as const)("%s keeps its drift status and prescription but holds the merge back with no install command", async (label, status) => {
			if (label === "missing file") mockReadFile.mockRejectedValue(enoent());
			else mockReadFile.mockResolvedValue(JSON.stringify({ mcpServers: {} }));
			const result = await run();
			expect(result.status).toBe(status);
			expect(result.prescription).toEqual({ key: "aide", entry: GLOBAL_ENTRY });
			expect(result.globalPackage).toEqual(UNCHECKED_PACKAGE);
			expect(result.instructions).toBe(DO_NOT_MERGE);
			expect(result.instructions).not.toContain("npm i");
		});

		it("an npx entry reports globalSwitch.state unchecked with the not-offered instructions", async () => {
			mockReadFile.mockResolvedValue(configWith({ command: "npx", args: ["-y", PKG] }));
			const result = await run();
			expect(result.status).toBe("differs");
			expect(result.globalSwitch).toEqual({ key: "aide", ...UNCHECKED_PACKAGE });
			expect(result.instructions).toBe(NOT_OFFERED);
			expect(result.instructions).not.toContain("npm i");
		});

		it("a canonical global entry matches and never reads the answer", async () => {
			mockReadFile.mockResolvedValue(configWith(GLOBAL_ENTRY));
			const result = await run();
			expect(result.status).toBe("matches");
			expect(readGlobalInstall).not.toHaveBeenCalled();
		});
	});
});
