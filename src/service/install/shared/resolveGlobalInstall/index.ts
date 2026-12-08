import type { GlobalInstall } from "@/types/index.js";
import inspectGlobalRoot from "../inspectGlobalRoot/index.js";
import askNpmRoot from "./askNpmRoot/index.js";
import locateSelf from "./locateSelf/index.js";

/**
 * Settles whether the aide package is installed globally on this machine: the one
 * place that judges it. The running server proves itself first when it is the global
 * install, so npm is not asked; otherwise npm is asked for its global folder exactly
 * once and the package and any former AIDE package are read from that folder. A
 * check that could not run is `unchecked`, never `missing`. The answer is never
 * cached here; sharing it across one call's categories is `shareGlobalInstall`'s job.
 */
export default async function resolveGlobalInstall(): Promise<GlobalInstall> {
	// 1. The running server is the global install: its own entry proves it, no npm.
	const entry = await locateSelf();
	if (entry !== null) return { state: "installed", entry };

	// 2. Ask npm where its global folder is, once. A failure means the check could not run.
	const npmRoot = await askNpmRoot();
	if (npmRoot.error) return { state: "unchecked", reason: npmRoot.error.message };

	// 3. Read the package and any former package from that folder.
	return inspectGlobalRoot({ root: npmRoot.data });
}
