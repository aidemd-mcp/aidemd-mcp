import { spawn } from "node:child_process";

/**
 * Starts the observer page in the background by running the package's own
 * `view` command as a detached child: no window, no stdio, not waited for, so
 * the hook that calls it settles at once and the page outlives it. `view`
 * takes the port from the user's setting and list, keeps a running observer
 * and replaces an older one, so two hooks racing start at most one (brief
 * commitment #24).
 *
 * Contract: never throws and never awaits. A spawn that fails, synchronously
 * or through the child's `error` event, is swallowed: a missing page must
 * never fail the host's hook.
 */
export default function launchObserver({ entryScript }: { entryScript: string }): void {
	try {
		const child = spawn(process.execPath, [entryScript, "view"], {
			detached: true,
			stdio: "ignore",
			windowsHide: true,
		});
		child.on("error", () => {});
		child.unref();
	} catch {
		// A launch that cannot start is the same as an observer that stays down; the hook goes on.
	}
}
