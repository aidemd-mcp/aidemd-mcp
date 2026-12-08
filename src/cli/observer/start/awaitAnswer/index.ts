import findRunningObserver from "@/observer/findRunningObserver/index.js";
import type { RunningObserver } from "@/observer/types/index.js";

/** How long `observer start --detach` waits for the background observer to answer. */
export const DETACH_TIMEOUT_MS = 10_000;
/** How often the wait probes for an answer. */
export const POLL_INTERVAL_MS = 250;

/**
 * Probes `findRunningObserver()` at once and then every `intervalMs` until an observer answers
 * (returned) or `timeoutMs` has passed (null). Any observer counts, whichever process started it.
 * One probe always happens, even with a zero timeout. Never throws.
 */
export default async function awaitAnswer({
	timeoutMs,
	intervalMs,
}: {
	timeoutMs: number;
	intervalMs: number;
}): Promise<RunningObserver | null> {
	const deadline = Date.now() + timeoutMs;
	for (;;) {
		const running = await findRunningObserver();
		if (running !== null) return running;
		if (Date.now() >= deadline) return null;
		await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
	}
}
