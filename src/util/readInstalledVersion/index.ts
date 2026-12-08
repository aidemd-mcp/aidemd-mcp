import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * In dist this module lives at dist/util/readInstalledVersion/index.js.
 * Walking up 3 directories reaches the package root where package.json resides.
 */
const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const PACKAGE_JSON_PATH = join(MODULE_DIR, "..", "..", "..", "package.json");

/**
 * The version the aide package's package.json names on disk right now, read
 * fresh on every call, so a caller can see a version a global install put on
 * disk after this process started. It is NOT the running version (that is
 * `readPackageVersion`). Returns null when the file cannot be read, is not
 * JSON or holds no string version; never throws, never caches.
 */
export default function readInstalledVersion(): string | null {
	try {
		const raw = readFileSync(PACKAGE_JSON_PATH, "utf-8");
		const pkg = JSON.parse(raw) as { version?: unknown };
		return typeof pkg.version === "string" && pkg.version !== "" ? pkg.version : null;
	} catch {
		return null;
	}
}
