import detectFramework from "@/service/install/detectFramework/index.js";
import shareGlobalInstall from "@/service/install/shared/shareGlobalInstall/index.js";
import checkHooksConfig from "@/tools/upgrade/checkHooksConfig/index.js";

/**
 * Reports whether the project's Claude Code hooks need applying, so boot can
 * point the user at the upgrade. Boot must agree with `aide_upgrade` on what
 * counts as stale, so the judgement is the upgrade's own: the same framework
 * auto-detection (no override, as when the upgrade runs without a framework)
 * and the same `checkHooksConfig`. Any result that is neither `matches` nor `unchecked`
 * is stale, which covers every drift kind the upgrade reports: AIDE entries left in the shared
 * `.claude/settings.json`, a local `.claude/settings.local.json` that is missing, old,
 * stale or lacks the session-end timeout, a `.gitignore` without the local-file line,
 * a settings file that cannot be parsed, and no global install of the aide server
 * (npm answered and the package is not there; the upgrade reports it as drift too).
 * A global-install check that could not run is silent: the upgrade reports it as
 * `unchecked`, not drift, so boot does not call it stale either. A `tip` (git tracks the local file) rides on a `matches` result and is never stale
 * on its own. A framework with no hooks yields no results and is never flagged. One
 * `shareGlobalInstall()` reader serves the call, so aide_info asks npm at most once.
 *
 * Never rejects: boot is read-only reporting and a check that cannot be made
 * must stay silent rather than break it, so any failure resolves to false.
 */
export default async function detectStaleHooks(root: string): Promise<boolean> {
	try {
		const config = await detectFramework(root);
		const results = await checkHooksConfig({
			projectRoot: root,
			framework: config.framework,
			readGlobalInstall: shareGlobalInstall(),
		});
		return results.some((result) => result.status !== "matches" && result.status !== "unchecked");
	} catch {
		return false;
	}
}
