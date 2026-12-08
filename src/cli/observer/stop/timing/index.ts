/** How long `observer stop` waits for the observer's process to exit after the stop request. */
export const STOP_TIMEOUT_MS = 5_000;
/** How often the waits poll whether the process is gone. */
export const STOP_INTERVAL_MS = 100;
/** How long `observer stop --force` waits for the process to exit after it is ended. */
export const FORCE_TIMEOUT_MS = 3_000;
