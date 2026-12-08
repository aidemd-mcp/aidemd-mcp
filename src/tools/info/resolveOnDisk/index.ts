import readInstalledVersion from "@/util/readInstalledVersion/index.js";
import isVersionBehind from "@/util/isVersionBehind/index.js";
import type { OnDiskVersion } from "@/types/index.js";

/**
 * The version installed on disk for the package this server runs, read fresh,
 * and whether it is newer than the running one. A fact for the orchestrator to
 * state, never advice. Null when the version on disk cannot be read; never throws.
 */
export default function resolveOnDisk({ running }: { running: string }): OnDiskVersion | null {
	const version = readInstalledVersion();
	if (version === null) return null;
	return { version, newer: isVersionBehind(running, version) };
}
