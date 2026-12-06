import { readFile } from "node:fs/promises";
import { parse } from "@/service/session/records/shared/presenceRecord/index.js";
import parseJson from "@/service/session/records/shared/readObserverRecord/parseJson/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";

/**
 * The log id of one conversation: the `sessionId` link in its Claude id's
 * presence when there is one (an observer log from before the per-conversation
 * logs, or a `/clear`-joined id), else the Claude id itself (brief commitment
 * 29). The SessionStart hook and the server compute it the same way, so they
 * name one log with no coordination. Never throws: an unreadable, missing or
 * malformed presence counts as none. Zod-free, because the hook calls it.
 */
export default async function resolveLogId({
	projectKey,
	claudeSessionId,
}: {
	projectKey: string;
	claudeSessionId: string;
}): Promise<string> {
	try {
		const content = await readFile(resolvePresenceFile({ projectKey, claudeSessionId }), "utf-8");
		const json = parseJson(content);
		const presence = json === undefined ? null : parse(json);
		return presence?.claudeSessionId === claudeSessionId ? (presence.sessionId ?? claudeSessionId) : claudeSessionId;
	} catch {
		return claudeSessionId;
	}
}
