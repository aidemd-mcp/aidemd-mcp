import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * In dist this module lives at dist/util/readPackageVersion/index.js.
 * Walking up 3 directories reaches the package root where package.json resides.
 */
const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const PACKAGE_JSON_PATH = join(MODULE_DIR, "..", "..", "..", "package.json");

/** Reads package.json once, at module load; "unknown" when it cannot be read or holds no version. */
function readVersionFromDisk(): string {
	try {
		const raw = readFileSync(PACKAGE_JSON_PATH, "utf-8");
		const pkg = JSON.parse(raw) as { version?: string };
		return pkg.version ?? "unknown";
	} catch {
		return "unknown";
	}
}

const RUNNING_VERSION = readVersionFromDisk();

/**
 * The version this process runs, read when the process loads this module
 * (every entry imports it statically, so that is process start) and kept for
 * the life of the process; a later install that replaces package.json on disk
 * does not change it. For the version on disk now use `readInstalledVersion`.
 * Returns "unknown" when the file could not be read or held no version; never throws.
 */
export default function readPackageVersion(): string {
	return RUNNING_VERSION;
}
