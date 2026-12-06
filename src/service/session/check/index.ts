import decideHoldLines from "@/service/session/check/decideHoldLines/index.js";
import findHolders from "@/service/session/check/findHolders/index.js";
import appendHold from "@/service/session/records/appendHold/index.js";
import listConversations from "@/service/session/records/listConversations/index.js";
import readLastHold from "@/service/session/records/readLastHold/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import type { CallerRef, CheckVerdict } from "@/service/session/types/index.js";

/**
 * The one-open-session check (brief commitments 6, 17, 18, 19, 23). From the session records alone it
 * answers `halt` naming every other open conversation of the project, `clean` when none is open, or
 * `error` when the records cannot be read. It also records each hold's start and end in the caller's
 * log: `halted` once when the hold starts, `halt_cleared` once when it ends, and nothing between.
 *
 * Flow: the project key, the project's conversations, the holders among them, the verdict, the
 * caller's last hold line, the hold lines to append (pure decision), then the appends in order. A
 * failed append changes nothing: the verdict stands, and the next check decides again from the log.
 * The check never closes, reopens or deletes anything, starts nothing, and reads no observer page or
 * transcript beyond what the records' liveness already carries.
 */
export default async function check({
	projectRoot,
	caller,
}: {
	projectRoot: string;
	caller: CallerRef;
}): Promise<CheckVerdict> {
	// 1. The project's key; the runtime folder names are derived from it.
	const { projectKey } = resolve({ projectRoot });

	// 2. Every conversation of the project (the caller's own without liveness: it never holds); unreadable records are an error verdict and record nothing.
	const listed = await listConversations({ projectKey, now: Date.now(), caller });
	if (listed.error !== undefined) {
		return { verdict: "error", cause: `${listed.error.code}: ${listed.error.message}` };
	}

	// 3. The open conversations that are not the caller's own.
	const holders = findHolders({ conversations: listed.data, caller });

	// 4. The verdict: halt naming the holders, else clean.
	const verdict: CheckVerdict = holders.length > 0 ? { verdict: "halt", holders } : { verdict: "clean" };

	// 5. The caller's last hold line, so a hold is recorded once at its start and once at its end.
	const lastHold = await readLastHold({ projectKey, logId: caller.logId });

	// 6. The hold lines this check adds, if any.
	const lines = decideHoldLines({ lastHold, holders: holders.map(({ ref }) => ref) });

	// 7. Append them in order; a failed append changes nothing.
	for (const line of lines) await appendHold({ projectRoot, kind: line.kind, holders: line.holders });

	// 8. Answer.
	return verdict;
}
