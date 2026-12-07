import { toolNames } from "@aidemd-mcp/telemetry-contract";

import type { UsageCounts } from "../../types/index.js";

/**
 * Folds a raw tool tally into the contract's fixed keys: each tool name the
 * contract lists keeps its count, and every other name (including a literal
 * `unknown`) is summed into `unknown`, so no unlisted name can become a key.
 */
export default function mapToolCalls(toolCalls: Record<string, number>): UsageCounts["toolCalls"] {
	const mapped = Object.fromEntries([...toolNames, "unknown"].map((key) => [key, 0])) as UsageCounts["toolCalls"];
	const listed = new Set<string>(toolNames);
	for (const [name, count] of Object.entries(toolCalls)) {
		if (listed.has(name)) mapped[name as keyof UsageCounts["toolCalls"]] += count;
		else mapped.unknown += count;
	}
	return mapped;
}
