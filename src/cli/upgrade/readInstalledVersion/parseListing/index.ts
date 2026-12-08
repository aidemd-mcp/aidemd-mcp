import aidePackage from "@/service/install/shared/aidePackage/index.js";
import type { Result } from "@/types/index.js";

/**
 * Reads the aide package's version out of `npm ls -g <name> --depth=0 --json`'s stdout. Pure:
 * `dependencies[<name>].version` as a string is the data; valid JSON without that entry is
 * `not-installed`; text that is not JSON, or an entry whose version is not a string, is
 * `unreadable`.
 */
export default function parseListing(stdout: string): Result<string, "not-installed" | "unreadable"> {
	let listing: unknown;
	try {
		listing = JSON.parse(stdout);
	} catch (cause) {
		return { error: { code: "unreadable", message: "npm's listing was not JSON", cause } };
	}

	const dependencies = (listing as { dependencies?: Record<string, { version?: unknown } | undefined> } | null)?.dependencies;
	const entry = dependencies?.[aidePackage.name];
	if (entry === undefined || entry === null) {
		return { error: { code: "not-installed", message: `${aidePackage.name} is not in npm's global listing` } };
	}
	if (typeof entry.version !== "string") {
		return { error: { code: "unreadable", message: "npm's listing gave no version for the package" } };
	}
	return { data: entry.version };
}
