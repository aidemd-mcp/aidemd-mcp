import format from "@/util/utcDate/format/index.js";
import appendLine from "../shared/appendLine/index.js";
import classifyAgent from "./classifyAgent/index.js";

/** Whether this process has already claimed its one agent line. */
let recorded = false;

/**
 * Appends this process's host agent kind (`claude-code`, `cursor` or `other`)
 * to today's (UTC) tally file, at most once per server process. The raw
 * client name never reaches disk.
 *
 * The telemetry contract counts server processes started per agent, each
 * once; the guard makes that hold even if the client initializes twice. The
 * first call claims the flag synchronously, before any await, so two calls in
 * the same tick cannot both append; every later call resolves without
 * appending, whatever its `clientName`. The flag is spent even when the append
 * fails: a lost line is never retried, so a second initialize cannot add a
 * second line or count the agent on another day.
 *
 * Never rejects: a busy or unreadable store loses this one line and nothing else.
 */
export default async function recordAgent({
	clientName,
	now,
}: {
	clientName: string | undefined;
	now?: Date;
}): Promise<void> {
	if (recorded) return;
	recorded = true;
	try {
		await appendLine({ day: format({ at: now ?? new Date() }), line: { agent: classifyAgent(clientName) } });
	} catch {
		// A lost agent line costs one session in a daily total; a failed call costs the user's pipeline.
	}
}
