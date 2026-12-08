import { spawn } from "node:child_process";

/**
 * Starts the observer page in the background by running the package's own
 * `observer start` command as a detached child: no window, no stdio, not
 * waited for, so the caller settles at once and the page outlives it. The
 * child is the foreground `observer start`, which takes the port from the
 * user's record, setting and list and keeps any observer that already
 * answers, so two launches racing start at most one (brief commitment #24).
 *
 * The hook calls it with no flags when no observer answers; `observer start
 * --detach` passes `--port` when one was given and then waits for an answer.
 * `--detach` itself is never passed on: the child is the long-lived observer.
 *
 * Contract: never throws and never awaits. A spawn that fails, synchronously
 * or through the child's `error` event, is swallowed: a missing page must
 * never fail the host's hook.
 */
export default function launchObserver({
	entryScript,
	flags = [],
}: {
	entryScript: string;
	flags?: string[];
}): void {
	try {
		const child = spawn(process.execPath, [entryScript, "observer", "start", ...flags], {
			detached: true,
			stdio: "ignore",
			windowsHide: true,
		});
		child.on("error", () => {});
		child.unref();
	} catch {
		// A launch that cannot start is the same as an observer that stays down; the caller goes on.
	}
}
