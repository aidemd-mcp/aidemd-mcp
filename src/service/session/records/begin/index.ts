import createLog from "@/service/session/records/shared/createLog/index.js";
import holdsOrchestrationBegan from "@/service/session/records/shared/holdsOrchestrationBegan/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import { beginInputSchema } from "@/service/session/records/shared/schema/index.js";
import { build } from "@/service/session/records/shared/statusLine/index.js";
import resolveConversation from "@/service/session/records/record/session/resolveConversation/index.js";
import store from "@/service/session/records/record/store/index.js";
import type { BeginOutcome } from "@/service/session/records/types/index.js";
import describeError from "@/util/describeError/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";

/**
 * Records that this session ran /aide: one `orchestration_began` line, with exactly the fields
 * the agent reported, in the conversation's own log (brief commitments 3(b), 5, 45). The log is the
 * one its SessionStart hook created; only when there is none (a host without AIDE's hooks, or a
 * hook killed before it wrote) is it created here, with `started { by: "server" }` first, so a
 * conversation never gets a second log or a second `started`. An archived log is restored first.
 * When the log already holds an `orchestration_began` (read once, then cached on the process
 * session) nothing is written and the first fields win (`already-began`). Invalid details, an
 * unresolvable project or a failed write come back as `write-failed` with the reason. It never
 * throws and never starts a process.
 */
export default async function begin({
	projectRoot,
	details,
}: {
	projectRoot: string;
	details: { projectRoot?: string; kanbanTag?: string };
}): Promise<BeginOutcome> {
	// 1. Session: resolved first so every outcome names it.
	const session = await resolveConversation();
	const { sessionId } = session;

	// 2. Validate the reported fields.
	const parsed = beginInputSchema.safeParse(details);
	if (!parsed.success) {
		const detail = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
		return { outcome: "write-failed", created: false, sessionId, detail };
	}

	// 3. The project's folders, then the session's log: the hook's, or one made here.
	let projectKey: string;
	try {
		projectKey = resolve({ projectRoot }).projectKey;
	} catch (error) {
		return { outcome: "write-failed", created: false, sessionId, detail: describeError({ error }) };
	}
	const located = await locateLog({ projectKey, logId: sessionId, restore: true });
	let created = false;
	if (located === "archived") {
		return { outcome: "write-failed", created, sessionId, detail: "the session's archived log could not be restored" };
	}
	if (located === "missing") {
		const line = build({
			logId: sessionId,
			pid: session.pid,
			now: Date.now(),
			fields: {
				kind: "started",
				by: "server",
				...(session.claudeSessionId === null ? {} : { claudeSessionId: session.claudeSessionId }),
			},
		});
		const made = await createLog({ projectKey, logId: sessionId, line: { ...line, seq: session.nextSeq() } });
		if (made === "failed") {
			return { outcome: "write-failed", created, sessionId, detail: "the session's log could not be created" };
		}
		created = made === "created";
	}

	// 4. One start record per session: the first one's fields win.
	if (session.beganRecorded) return { outcome: "already-began", created, sessionId };
	if (!created && (await holdsOrchestrationBegan({ projectKey, logId: sessionId }))) {
		session.beganRecorded = true;
		return { outcome: "already-began", created, sessionId };
	}

	// 5. Record exactly the given fields.
	const stored = await store({ projectRoot, event: { kind: "orchestration_began", ...parsed.data } });
	if (!stored.written) return { outcome: "write-failed", created, sessionId, detail: stored.detail };
	session.beganRecorded = true;
	return { outcome: "recorded", created, sessionId };
}
