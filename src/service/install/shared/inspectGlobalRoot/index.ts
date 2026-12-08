import { access } from "node:fs/promises";
import { join } from "node:path";
import type { GlobalInstall } from "@/types/index.js";
import aidePackage from "../aidePackage/index.js";
import resolveBinEntry from "../resolveBinEntry/index.js";

/** Whether a package's manifest exists under the global root. */
async function hasManifest({ root, name }: { root: string; name: string }): Promise<boolean> {
	try {
		await access(join(root, name, "package.json"));
		return true;
	} catch {
		return false;
	}
}

/**
 * Judges the aide package's global install from the filesystem alone, given the
 * global folder npm named (npm is never asked here). `installed` carries the
 * package's bin entry. `missing` is the package absent, or present with no usable
 * bin (a broken install, which the install command repairs); it always carries
 * `root`, and when a former AIDE package (`aidePackage.formerNames`, in list order)
 * sits in the folder it carries that `formerName` and the force install command,
 * since the former package owns the `aidemd-mcp` bin and npm refuses the plain
 * install with EEXIST. `unchecked` is an entry whose path contains a `"`, which
 * no hook command can quote. Never throws.
 */
export default async function inspectGlobalRoot({ root }: { root: string }): Promise<GlobalInstall> {
	if (await hasManifest({ root, name: aidePackage.name })) {
		const entry = await resolveBinEntry({ packageDir: join(root, aidePackage.name) });
		if (entry !== null) {
			if (entry.includes('"')) {
				return { state: "unchecked", reason: "the global install's path contains a double quote, which no hook command can quote" };
			}
			return { state: "installed", entry };
		}
	}

	for (const formerName of aidePackage.formerNames) {
		if (await hasManifest({ root, name: formerName })) {
			return { state: "missing", root, installCommand: aidePackage.forceInstallCommand, formerName };
		}
	}
	return { state: "missing", root, installCommand: aidePackage.installCommand };
}
