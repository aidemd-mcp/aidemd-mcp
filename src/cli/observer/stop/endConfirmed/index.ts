import findRunningObserver from "@/observer/findRunningObserver/index.js";
import awaitExit from "@/observer/shared/awaitExit/index.js";
import type { RunningObserver } from "@/observer/types/index.js";
import { FORCE_TIMEOUT_MS, STOP_INTERVAL_MS } from "../timing/index.js";

/**
 * Ends the observer's process, but only the one `findRunningObserver` confirms right now: the
 * recorded pid answering on the recorded port (the probe already refuses an answer whose pid
 * differs from the record's). Anything else is `unconfirmed` and nothing is signalled, so a pid
 * the operating system has since given to another program is never ended. Confirmed, the process
 * is ended (a throw because it already exited counts as ended) and `awaitExit` decides between
 * `ended` and `survived`. The only place the CLI ends a process, and only that confirmed one.
 */
export default async function endConfirmed({
	observer,
}: {
	observer: RunningObserver;
}): Promise<"ended" | "unconfirmed" | "survived"> {
	const current = await findRunningObserver();
	if (current === null || current.pid !== observer.pid || current.port !== observer.port) return "unconfirmed";

	try {
		process.kill(observer.pid);
	} catch {
		// Already gone between the confirmation and the signal: ended all the same.
	}

	const exited = await awaitExit({ pid: observer.pid, timeoutMs: FORCE_TIMEOUT_MS, intervalMs: STOP_INTERVAL_MS });
	return exited ? "ended" : "survived";
}
