import { readFile } from "node:fs/promises";
import type { InitStep, McpPrescription, ReadGlobalInstall } from "@/types/index.js";
import aidePackage from "../shared/aidePackage/index.js";
import describeGlobalPackage from "../shared/describeGlobalPackage/index.js";
import planInstallInstruction from "../shared/planInstallInstruction/index.js";

/** Read a file, returning empty string if it doesn't exist. */
async function safeReadFile(path: string): Promise<string> {
	try {
		return await readFile(path, "utf-8");
	} catch {
		return "";
	}
}

/**
 * Build the MCP server entry the install prescribes: the globally installed
 * bin by its bare name (`aidemd-mcp`, no args) on every platform, as verified
 * by the Windows launch probe. Never a machine-specific path.
 */
export function mcpEntry(): McpPrescription["entry"] {
	return { command: aidePackage.command, args: [] };
}

/**
 * Inspect the project's MCP config and return a planning step for the aide
 * server entry.
 *
 * Returns `exists` when an aide entry is already present. Returns
 * `would-create` with a McpPrescription when the entry is absent.
 * If the config file exists but contains malformed JSON, returns
 * `would-create` with `configMalformed: true` so the agent can surface
 * the issue to the user.
 *
 * Every `would-create` result also carries `globalPackage` (the call's one
 * global-install answer, read through `readGlobalInstall`, shown as `installed`,
 * `missing` with the install command, or `unchecked` with the reason): the global
 * install is a setup step the consumer runs before writing the entry. The
 * `exists` result never does, and never reads the answer. An absent-entry
 * `would-create` whose package is `missing` also carries `instructions` telling the
 * agent to run the install before merging, and not to merge if it fails; when the
 * check was `unchecked` the instructions say not to merge yet and name no install
 * command. A malformed config never carries `instructions`.
 *
 * This helper never writes to disk — it is a planner only.
 */
export default async function wireMcp({
	mcpConfigPath,
	readGlobalInstall,
}: {
	mcpConfigPath: string;
	readGlobalInstall: ReadGlobalInstall;
}): Promise<InitStep> {
	const prescription: McpPrescription = { key: "aide", entry: mcpEntry() };
	const existing = await safeReadFile(mcpConfigPath);

	if (existing) {
		try {
			const config = JSON.parse(existing);
			const servers = config.mcpServers || {};
			if ("aide" in servers || "aidemd-mcp" in servers) {
				return {
					name: "MCP config (aide)",
					status: "exists",
					category: "mcp",
					filePath: mcpConfigPath,
				};
			}
		} catch {
			return {
				name: "MCP config (aide)",
				status: "would-create",
				category: "mcp",
				filePath: mcpConfigPath,
				prescription,
				configMalformed: true,
				globalPackage: describeGlobalPackage(await readGlobalInstall()),
			};
		}
	}

	const globalPackage = describeGlobalPackage(await readGlobalInstall());
	const instructions = planInstallInstruction(globalPackage);
	return {
		name: "MCP config (aide)",
		status: "would-create",
		category: "mcp",
		filePath: mcpConfigPath,
		prescription,
		globalPackage,
		...(instructions && { instructions }),
	};
}
