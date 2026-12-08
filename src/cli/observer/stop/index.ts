import findRunningObserver from "@/observer/findRunningObserver/index.js";
import awaitExit from "@/observer/shared/awaitExit/index.js";
import requestShutdown from "@/observer/shared/requestShutdown/index.js";
import isProcessRunning from "@/util/isProcessRunning/index.js";
import readPackageVersion from "@/util/readPackageVersion/index.js";
import type { StopOutcome } from "../types/index.js";
import endConfirmed from "./endConfirmed/index.js";
import formatOutcome from "./formatOutcome/index.js";
import formatUsage from "../formatUsage/index.js";
import parseArgs from "./parseArgs/index.js";
import { STOP_INTERVAL_MS, STOP_TIMEOUT_MS } from "./timing/index.js";

const EXIT_OK = 0;
const EXIT_STUCK = 1;
const EXIT_USAGE = 2;

/**
 * The `observer stop` action. Recipe: parse the arguments (help and invalid input exit 2); find
 * the running observer (none: "not running", 0); send the stop request with the stop header and
 * this CLI's version and, unless the observer refused it, wait up to five seconds for its process
 * to exit; gone means stopped, 0. Still running: without `--force` that is stuck (`refused` or
 * `timeout`, 1); with `--force`, `endConfirmed` ends the process only when it is still confirmed
 * as the recorded observer: ended is forced (0), unconfirmed is stuck (1) unless the process is
 * gone after all (stopped, 0), survived is stuck (1). The record stays on disk, so the next start
 * reuses its port and token. Works against any running version: a current observer accepts the
 * stop header from any caller; an observer from 0.26.0 or older ignores the header and stops
 * because this CLI is newer. Never ends a process without `--force`, never starts or installs
 * anything and never calls `process.exit`; the dispatcher owns the exit. Stuck outcomes print on
 * stderr, the others on stdout.
 */
export default async function stop({ args }: { args: string[] }): Promise<number> {
	// 1. Parse the arguments.
	const parsed = parseArgs(args);
	if (parsed.kind === "help") {
		process.stdout.write(formatUsage());
		return EXIT_USAGE;
	}
	if (parsed.kind === "invalid") {
		process.stderr.write(`Error: ${parsed.message}\n${formatUsage()}`);
		return EXIT_USAGE;
	}

	// 2. Find the running observer; none is a plain answer, not a failure.
	const version = readPackageVersion();
	const running = await findRunningObserver();
	if (running === null) return report({ outcome: { kind: "not-running" }, version });

	// 3. Ask it to stop and wait for its process to go; a refusal skips the wait.
	const answer = await requestShutdown({ observer: running, version });
	if (answer !== "refused") {
		const exited = await awaitExit({ pid: running.pid, timeoutMs: STOP_TIMEOUT_MS, intervalMs: STOP_INTERVAL_MS });
		if (exited) return report({ outcome: { kind: "stopped", observer: running }, version });
	}

	// 4. Still running: without --force that is the answer.
	if (!parsed.force) {
		const reason = answer === "refused" ? "refused" : "timeout";
		return report({ outcome: { kind: "stuck", observer: running, reason }, version });
	}

	// 5. --force: end the process only when it is still confirmed as the recorded observer.
	const ended = await endConfirmed({ observer: running });
	if (ended === "ended") return report({ outcome: { kind: "forced", observer: running }, version });
	if (ended === "survived") return report({ outcome: { kind: "stuck", observer: running, reason: "survived" }, version });
	if (!isProcessRunning(running.pid)) return report({ outcome: { kind: "stopped", observer: running }, version });
	return report({ outcome: { kind: "stuck", observer: running, reason: "unconfirmed" }, version });
}

/** Prints the outcome's lines (stuck on stderr, the rest on stdout) and returns the exit code. */
function report({ outcome, version }: { outcome: StopOutcome; version: string }): number {
	const text = `${formatOutcome({ outcome, version }).join("\n")}\n`;
	if (outcome.kind === "stuck") {
		process.stderr.write(text);
		return EXIT_STUCK;
	}
	process.stdout.write(text);
	return EXIT_OK;
}
