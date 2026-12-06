import { unlink } from "node:fs/promises";
import resolveArchivedLog from "@/util/runtimePaths/resolveArchivedLog/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import listSessionIds from "@/service/session/records/shared/listSessionIds/index.js";
import readPresence from "@/service/session/records/shared/readPresence/index.js";
import updateEntry from "@/service/session/records/shared/statusIndex/updateEntry/index.js";
import type { DeleteOutcome } from "@/service/session/records/types/index.js";

/**
 * Permanently deletes one archived session's event log and every hook presence linked only to it,
 * and its entry in the project status index, and nothing else: no folder, no other session (nor its presence), no unlinked
 * presence, no `observer.json`, nothing under the project root. The session is addressed by project
 * key and session id and only an archived log is ever touched (a session still in the events folder
 * is not found here), so a session must be archived before it can be deleted. An unsafe key or id
 * and a missing archived session are returned as values; an unlink failure other than a vanished
 * file throws. An old ended mark is left where it is (no old record is rewritten or deleted). The
 * presence goes only after the log is gone. An index failure never changes the outcome.
 *
 * A presence is linked to the deleted session when its `sessionId` or `earlierSessionIds` names it.
 * It is removed only when none of its other linked ids still has a log; otherwise it is left exactly
 * as it is, because a resumed conversation's other session still uses it. Its link to the deleted id
 * is ignored by every reader, since that session has no log left.
 */
export default async function deleteSession(input: { projectKey: string; sessionId: string }): Promise<DeleteOutcome> {
	// Turn key and id into the archived file's path; an unsafe key or id is rejected, never resolved.
	let path: string;
	try {
		path = resolveArchivedLog(input);
	} catch (error) {
		return { outcome: "invalid-id", detail: (error as Error).message };
	}

	// Remove exactly this one file; no file means nothing archived under that id.
	try {
		await unlink(path);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return { outcome: "not-found" };
		throw error;
	}

	// Then the session's index entry and every presence linked only to it; a file already gone is fine.
	await updateEntry({ projectKey: input.projectKey, logId: input.sessionId, entry: null });
	const [presences, keptIds] = await Promise.all([
		readPresence({ projectKey: input.projectKey }),
		listSessionIds({ projectKey: input.projectKey }),
	]);
	const linked = presences.filter((presence) => {
		const links = [presence.sessionId, ...(presence.earlierSessionIds ?? [])];
		if (!links.includes(input.sessionId)) return false;
		return !links.some((id) => id !== undefined && id !== input.sessionId && keptIds.includes(id));
	});
	const files = linked.map(({ claudeSessionId }) =>
		resolvePresenceFile({ projectKey: input.projectKey, claudeSessionId }),
	);
	await Promise.all(
		files.map((file) =>
			unlink(file).catch((error) => {
				if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
			}),
		),
	);

	return { outcome: "deleted" };
}
