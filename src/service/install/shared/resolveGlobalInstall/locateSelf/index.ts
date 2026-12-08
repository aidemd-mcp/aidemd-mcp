import { existsSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import classifyLaunch from "@/util/classifyLaunch/index.js";
import aidePackage from "../../aidePackage/index.js";
import resolveBinEntry from "../../resolveBinEntry/index.js";

const PACKAGE_SEGMENTS = ["node_modules", ...aidePackage.name.split("/")];

/** The nearest ancestor of `path` (itself included) that is the aide package's folder under a `node_modules`, or null. */
function findPackageDir({ path, isWindows }: { path: string; isWindows: boolean }): string | null {
	const fold = (value: string): string => (isWindows ? value.toLowerCase() : value);
	let candidate = path;
	for (;;) {
		const names = [dirname(dirname(candidate)), dirname(candidate), candidate].map((folder) => fold(basename(folder)));
		if (names.every((name, index) => name === fold(PACKAGE_SEGMENTS[index]!))) return candidate;
		const parent = dirname(candidate);
		if (parent === candidate) return null;
		candidate = parent;
	}
}

/**
 * Proves, without npm, that the running server is the global install, and returns
 * its entry; `null` when it cannot prove it, so the caller asks npm. The proof is
 * four things in a row: the entry's real path classifies as a `global` launch (no
 * `package.json` above its `node_modules`), it sits inside the aide package's
 * folder (`node_modules/@aidemd-mcp/aidemd-mcp`), that package's own `bin` names
 * this very file, and the path holds no `"` (it could not be quoted in a hook
 * command). `entryPath` and `platform` default to the running process. Never throws.
 */
export default async function locateSelf({
	entryPath = process.argv[1] ?? "",
	platform = process.platform,
}: { entryPath?: string; platform?: string } = {}): Promise<string | null> {
	let entryRealPath: string;
	try {
		entryRealPath = await realpath(entryPath);
	} catch {
		return null;
	}

	const launch = classifyLaunch({
		entryPath,
		entryRealPath,
		platform,
		hasPackageJson: (folder) => existsSync(join(folder, "package.json")),
	});
	if (launch !== "global") return null;

	const isWindows = platform === "win32";
	const packageDir = findPackageDir({ path: dirname(entryRealPath), isWindows });
	if (packageDir === null) return null;

	const binEntry = await resolveBinEntry({ packageDir });
	if (binEntry === null) return null;

	const normalize = (path: string): string => (isWindows ? path.toLowerCase() : path).replace(/\\/g, "/");
	if (normalize(binEntry) !== normalize(entryRealPath)) return null;

	const entry = entryRealPath.replace(/\\/g, "/");
	return entry.includes('"') ? null : entry;
}
