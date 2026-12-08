import isVersionBehind from "@/util/isVersionBehind/index.js";

/**
 * Whether new sessions already start on the latest published version, so the
 * orchestrator offers no reinstall. True when the version on disk is `latest`
 * or newer; false when it is older, unparseable or could not be read (null).
 */
export default function isLatestOnDisk({
	onDiskVersion,
	latest,
}: {
	onDiskVersion: string | null;
	latest: string;
}): boolean {
	if (onDiskVersion === null) return false;
	return onDiskVersion === latest || isVersionBehind(latest, onDiskVersion);
}
