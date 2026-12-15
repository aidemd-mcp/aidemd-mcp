import holdsOrchestrationBegan from "../../../shared/holdsOrchestrationBegan/index.js";
import type { ProcessSession } from "../../../types/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";

/**
 * Whether this session has run /aide. Only a session that did records the
 * stored-only kinds (`folder_moved`, `folder_allowed`), so the recorders ask
 * before they write. True when the process session already remembers it
 * (`beganRecorded`); otherwise true when the session's log holds an
 * `orchestration_began`. An unresolvable project or an unreadable log holds
 * none, so any throw answers false. It only answers: the caller decides to
 * cache the result on the process session (set `beganRecorded`), so the log is
 * read once.
 */
export default async function hasBegun({
	projectRoot,
	session,
}: {
	projectRoot: string;
	session: ProcessSession;
}): Promise<boolean> {
	if (session.beganRecorded) return true;
	try {
		return await holdsOrchestrationBegan({
			projectKey: resolve({ projectRoot }).projectKey,
			logId: session.sessionId,
		});
	} catch {
		return false;
	}
}
