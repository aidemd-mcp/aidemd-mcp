import { inputSchema } from "@/service/session/records/shared/schema/index.js";
import type { RecordOutcome } from "@/service/session/records/types/index.js";
import reopenConversation from "@/service/session/records/reopenConversation/index.js";
import resolveConversation from "@/service/session/records/record/session/resolveConversation/index.js";
import store from "@/service/session/records/record/store/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";

/**
 * Record one pipeline event: validate it, reopen its session when it reads closed, stamp the
 * event, append it to this session's log outside the project, then tell a running observer. A
 * report in a closed session first appends `reopened { by: "report" }` to the log, so the line
 * that brings the session back sorts before the event that needed it, and the outcome says
 * `reopened` so the tool can tell the agent (brief commitments 7, 22). Every outcome names the
 * session id, so the tool can tag its reply (brief commitment 90).
 *
 * Three kinds are refused here: `orchestration_began` as `start-refused` (only `begin` records
 * one), `folder_moved` as `move-refused` (only a finished move does, through `move`) and
 * `folder_allowed` as `allow-refused` (only a kept allow does, through `allow`). Every other
 * stored-only kind is `invalid`: the agent's intake does not know it.
 *
 * It never throws: recording must never fail or slow the pipeline, so every outcome is a value.
 * The reopening is best effort and never stops the recording. The log comes first: the line is on
 * disk before the observer hears of it, so the log is the source of truth and the live view is a
 * best-effort copy. The post is still attempted when the append failed (the reply then says
 * `write-failed`), and it is capped by `postToObserver`.
 */
export default async function record({
	projectRoot,
	input,
}: {
	projectRoot: string;
	input: unknown;
}): Promise<RecordOutcome> {
	// 1. Session. Resolved before validation so every outcome, even `invalid`, names it.
	const session = await resolveConversation();
	const { sessionId } = session;

	// 2. Validate. Nothing is written or posted for an invalid or refused input.
	if (isKindInput(input, "orchestration_began")) return { logged: "start-refused", delivered: false, reopened: false, sessionId };
	const parsed = inputSchema.safeParse(input);
	if (!parsed.success) {
		if (isKindInput(input, "folder_moved")) return { logged: "move-refused", delivered: false, reopened: false, sessionId };
		if (isKindInput(input, "folder_allowed")) return { logged: "allow-refused", delivered: false, reopened: false, sessionId };
		const detail = parsed.error.issues
			.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
			.join("; ");
		return { logged: "invalid", delivered: false, reopened: false, sessionId, detail };
	}

	// 3. A closed session is reopened before its event is appended; best effort.
	const reopened = await reopenFirst({ projectRoot, logId: sessionId, nextSeq: session.nextSeq });

	// 4. Stamp, append, then notify the observer.
	const stored = await store({ projectRoot, event: parsed.data });

	// 5. Report.
	if (stored.written) return { logged: "written", delivered: stored.delivered, reopened, sessionId };
	return { logged: "write-failed", delivered: stored.delivered, reopened, sessionId, detail: stored.detail };
}

/** True when the reopening line was appended; any failure on the way counts as not reopened. */
async function reopenFirst({
	projectRoot,
	logId,
	nextSeq,
}: {
	projectRoot: string;
	logId: string;
	nextSeq: () => number;
}): Promise<boolean> {
	try {
		const { projectKey } = resolve({ projectRoot });
		return (await reopenConversation({ projectKey, logId, by: "report", nextSeq })).outcome === "reopened";
	} catch {
		return false;
	}
}

/** True when the input names `kind`, whatever its other fields. */
function isKindInput(input: unknown, kind: string): boolean {
	return typeof input === "object" && input !== null && (input as { kind?: unknown }).kind === kind;
}
