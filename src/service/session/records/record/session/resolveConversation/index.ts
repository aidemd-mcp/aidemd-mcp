import type { ConversationBinding, ProcessSession } from "@/service/session/records/types/index.js";
import createSession from "@/service/session/records/record/session/createSession/index.js";
import createSessionId from "@/service/session/records/record/session/createSessionId/index.js";
import getSession from "@/service/session/records/record/session/index.js";
import state from "@/service/session/records/record/session/state/index.js";
import findConversationByPid from "@/service/session/records/shared/findConversationByPid/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import isSessionId from "@/util/runtimePaths/shared/isSessionId/index.js";

/**
 * Binds the process session to its conversation's log, once (brief commitments
 * 29 and 47), and returns it. With no `bindConversation` call it returns what
 * `getSession` gives (a per-process id, as before). Otherwise, at the first
 * call: (1) the presence whose `claudePid` is the server's nearest ancestor
 * pid gives the log and Claude ids; (2) else a safe environment Claude id
 * gives its log through `resolveLogId`; (3) else a per-process id. The session
 * is kept for the process: later calls, and concurrent first calls, share one
 * promise. It never rejects: every failed read is a step that did not match.
 */
export default function resolveConversation(): Promise<ProcessSession> {
	const { binding } = state;
	if (binding === undefined) return Promise.resolve(getSession());
	state.resolving ??= bindSession(binding);
	return state.resolving;
}

/** Runs the lookup for a bound server and installs the session it finds as the process's. */
async function bindSession(binding: ConversationBinding): Promise<ProcessSession> {
	const found = await findLogAndClaudeId(binding);
	state.session = createSession(found ?? { logId: createSessionId({ now: new Date() }), claudeSessionId: null });
	return state.session;
}

/** Steps (1) and (2) of the lookup; null when neither identifies a conversation. */
async function findLogAndClaudeId(
	binding: ConversationBinding,
): Promise<{ logId: string; claudeSessionId: string } | null> {
	const { claudeSessionId } = binding;
	const envId = claudeSessionId !== null && isSessionId(claudeSessionId) ? claudeSessionId : null;

	// A root that cannot name a project folder has no presence to search: the env id names its own log.
	let projectKey: string;
	try {
		projectKey = resolve({ projectRoot: binding.projectRoot }).projectKey;
	} catch {
		return envId === null ? null : { logId: envId, claudeSessionId: envId };
	}

	const pids = await binding.ancestorPids.catch((): number[] => []);
	const byPid = await findConversationByPid({ projectKey, pids });
	if (byPid !== null) return byPid;

	if (envId === null) return null;
	return { logId: await resolveLogId({ projectKey, claudeSessionId: envId }), claudeSessionId: envId };
}
