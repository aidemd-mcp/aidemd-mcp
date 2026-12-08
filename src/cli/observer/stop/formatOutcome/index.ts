import { STOP_TIMEOUT_MS } from "../timing/index.js";
import type { StopOutcome } from "../../types/index.js";

/**
 * The lines `observer stop` prints for an outcome, exactly as the spec words them. One line for
 * not running, stopped and forced (printed on stdout); two for stuck (printed on stderr): what
 * failed and what to do next. `version` is this CLI's own version, named when an observer refuses
 * to stop for it. No line carries the token.
 */
export default function formatOutcome({ outcome, version }: { outcome: StopOutcome; version: string }): string[] {
	if (outcome.kind === "not-running") return ["Observer not running."];

	const { observer } = outcome;
	const who = `version ${observer.version} (process ${observer.pid})`;
	const stopSeconds = STOP_TIMEOUT_MS / 1000;

	if (outcome.kind === "stopped") return [`Observer stopped: ${who} at ${observer.address}.`];
	if (outcome.kind === "forced") {
		return [`Observer ended by force: ${who} at ${observer.address} did not stop within ${stopSeconds} seconds of the stop request.`];
	}

	const forceHint = `Run aidemd-mcp observer stop --force to end it, or stop process ${observer.pid} by hand.`;
	switch (outcome.reason) {
		case "timeout":
			return [`Observer not stopped: ${who} still runs at ${observer.address} ${stopSeconds} seconds after the stop request.`, forceHint];
		case "refused":
			return [
				`Observer not stopped: ${who} at ${observer.address} refused the stop request; it stops only for an AIDE newer than this one (${version}).`,
				forceHint,
			];
		case "unconfirmed":
			return [
				`Observer not ended: process ${observer.pid} no longer answers as the recorded observer at ${observer.address}, so nothing was ended.`,
				`Stop process ${observer.pid} by hand if it is still an observer.`,
			];
		case "survived":
			return [
				`Observer not ended: process ${observer.pid} still runs after being ended by force.`,
				`Stop process ${observer.pid} by hand.`,
			];
	}
}
