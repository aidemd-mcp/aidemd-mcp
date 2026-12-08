import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GlobalInstall, UpgradeFileResult, UpgradeResult } from "@/types/index.js";

// The two things that reach outside the temp project: the machine's global install
// (counted here) and git (the hooks planner asks it whether the local file is tracked).
vi.mock("@/service/install/shared/resolveGlobalInstall/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/install/shared/planHooks/ignoreLocal/index.js", () => ({ default: vi.fn(async () => null) }));

import resolveGlobalInstall from "@/service/install/shared/resolveGlobalInstall/index.js";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import upgrade from "./index.js";

const mockResolveGlobalInstall = resolveGlobalInstall as ReturnType<typeof vi.fn>;

const INSTALLED: GlobalInstall = { state: "installed", entry: "/global/@aidemd-mcp/aidemd-mcp/dist/index.js" };
const MISSING: GlobalInstall = { state: "missing", root: "/global", installCommand: aidePackage.installCommand };
const UNCHECKED: GlobalInstall = { state: "unchecked", reason: "npm could not be run" };

const NPX_ENTRY = { command: "npx", args: ["-y", aidePackage.name] };
const GLOBAL_ENTRY = { command: aidePackage.command, args: [] };

let tempDir: string;

beforeEach(async () => {
	vi.clearAllMocks();
	mockResolveGlobalInstall.mockResolvedValue(INSTALLED);
	tempDir = await mkdtemp(join(tmpdir(), "aide-upgrade-global-install-"));
});

afterEach(async () => {
	await rm(tempDir, { recursive: true, force: true });
});

/** Writes the project's MCP config (`.mcp.json`, or Cursor's own file) with the given aide entry. */
async function writeMcpConfig(entry: { command: string; args: string[] }, configPath = ".mcp.json"): Promise<void> {
	await mkdir(join(tempDir, configPath, ".."), { recursive: true });
	await writeFile(join(tempDir, configPath), JSON.stringify({ mcpServers: { aide: entry } }, null, 2) + "\n", "utf-8");
}

/** The files of one category of the result. */
function filesOf(result: UpgradeResult, category: string): UpgradeFileResult[] {
	return result.categories.find((c) => c.category === category)!.files;
}

describe("upgrade — the global install is settled once per call", () => {
	it("resolves the install exactly once for an npx aide entry plus the hooks category", async () => {
		await writeMcpConfig(NPX_ENTRY);

		await upgrade(tempDir, "claude");

		expect(mockResolveGlobalInstall).toHaveBeenCalledTimes(1);
	});

	it("never resolves it for a bare global entry on a framework with no hooks", async () => {
		await writeMcpConfig(GLOBAL_ENTRY, ".cursor/mcp.json");

		await upgrade(tempDir, "cursor");

		expect(mockResolveGlobalInstall).not.toHaveBeenCalled();
	});

	it("resolves again on the next call, so an install made between two calls is seen", async () => {
		await writeMcpConfig(NPX_ENTRY);

		await upgrade(tempDir, "claude");
		await upgrade(tempDir, "claude");

		expect(mockResolveGlobalInstall).toHaveBeenCalledTimes(2);
	});
});

describe("upgrade — answer installed", () => {
	it("matches a bare global entry and plans the hooks, telling the user to install nothing", async () => {
		await writeMcpConfig(GLOBAL_ENTRY);

		const result = await upgrade(tempDir, "claude");

		expect(filesOf(result, "mcp")[0]!.status).toBe("matches");
		const hooks = filesOf(result, "hooks");
		expect(["missing", "differs", "matches"]).toContain(hooks[0]!.status);
		expect(hooks[0]!.canonicalContent).toContain(INSTALLED.entry);
		for (const file of [...filesOf(result, "mcp"), ...hooks]) {
			expect(file.globalPackage?.state).not.toBe("missing");
			expect(file.instructions ?? "").not.toContain("npm i");
		}
	});
});

describe("upgrade — answer unchecked", () => {
	it("matches a bare global entry, holds one unchecked hooks result, counts no drift and names no install", async () => {
		mockResolveGlobalInstall.mockResolvedValue(UNCHECKED);
		await writeMcpConfig(GLOBAL_ENTRY);

		const result = await upgrade(tempDir, "claude");

		expect(filesOf(result, "mcp")[0]!.status).toBe("matches");
		const hooks = result.categories.find((c) => c.category === "hooks")!;
		expect(hooks.files).toHaveLength(1);
		expect(hooks.files[0]!.status).toBe("unchecked");
		expect(hooks.files[0]!.canonicalContent).toBeUndefined();
		expect(hooks.summary.differs).toBe(0);
		expect(hooks.summary.missing).toBe(0);
		for (const category of result.categories) {
			for (const file of category.files) expect(file.instructions ?? "").not.toContain("npm i");
		}
	});

	it("keeps an npx entry as a switch that is not offered, with no install command", async () => {
		mockResolveGlobalInstall.mockResolvedValue(UNCHECKED);
		await writeMcpConfig(NPX_ENTRY);

		const [mcp] = filesOf(await upgrade(tempDir, "claude"), "mcp");

		expect(mcp!.status).toBe("differs");
		expect(mcp!.globalSwitch).toMatchObject({ key: "aide", state: "unchecked", reason: "npm could not be run" });
		expect(mcp!.instructions).not.toContain("npm i");
	});
});

describe("upgrade — answer missing", () => {
	it("names the same install command in the hooks result and the mcp switch, so the two categories agree", async () => {
		mockResolveGlobalInstall.mockResolvedValue(MISSING);
		await writeMcpConfig(NPX_ENTRY);

		const result = await upgrade(tempDir, "claude");

		const [mcp] = filesOf(result, "mcp");
		const [hooks] = filesOf(result, "hooks");
		expect(mcp!.globalSwitch).toMatchObject({ state: "missing", installCommand: aidePackage.installCommand });
		expect(hooks!.status).toBe("missing");
		expect(hooks!.globalPackage).toMatchObject({ state: "missing", installCommand: aidePackage.installCommand });
		expect(hooks!.instructions).toContain(`\`${aidePackage.installCommand}\``);
	});
});
