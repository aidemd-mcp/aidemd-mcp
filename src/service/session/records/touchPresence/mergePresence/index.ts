import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { TouchPresenceInput } from "@/service/session/records/types/index.js";

/** The most earlier links a presence keeps; the schema caps `earlierSessionIds` at the same number. */
const EARLIER_SESSION_IDS_MAX = 100;

/**
 * Merge one hook call into a Claude session's presence record (brief
 * commitments #72, 36). Pure. The newest `at` wins for `state`, `at` and
 * `hookEvent`: when the existing record is newer they stay, and only a missing
 * transcript path or pid is filled from the call; otherwise the call's state
 * and time win, its transcript path replaces the old one when it carries one,
 * and its `claudePid` replaces the stored one (a resume in a new process
 * carries a new pid). Links: an incoming `linkSessionId` becomes the current
 * `sessionId` (the latest link wins, because log ids are no longer sortable
 * timestamps) and the previous current one moves into `earlierSessionIds`;
 * with no incoming link, or the one already current, the links are kept as
 * they are. `earlierSessionIds` stays ascending, unique, never holds the
 * current link and keeps the newest 100. Absent fields are omitted, never
 * `undefined`.
 */
export default function mergePresence({
	existing,
	next,
}: {
	existing: Presence | null;
	next: TouchPresenceInput;
}): Presence {
	const linkFields = mergeLinks({ existing, link: next.linkSessionId });
	const existingIsNewer = existing !== null && Date.parse(existing.at) > Date.parse(next.at);

	if (existingIsNewer) {
		const transcriptPath = existing.transcriptPath ?? next.transcriptPath;
		const claudePid = existing.claudePid ?? next.claudePid;
		return {
			v: 1,
			claudeSessionId: existing.claudeSessionId,
			...linkFields,
			state: existing.state,
			at: existing.at,
			hookEvent: existing.hookEvent,
			...(transcriptPath !== undefined ? { transcriptPath } : {}),
			...(claudePid !== undefined ? { claudePid } : {}),
		};
	}

	const transcriptPath = next.transcriptPath ?? existing?.transcriptPath;
	const claudePid = next.claudePid ?? existing?.claudePid;
	return {
		v: 1,
		claudeSessionId: next.claudeSessionId,
		...linkFields,
		state: next.state,
		at: next.at,
		hookEvent: next.hookEvent,
		...(transcriptPath !== undefined ? { transcriptPath } : {}),
		...(claudePid !== undefined ? { claudePid } : {}),
	};
}

/** The link fields of the merged record: the incoming link current and the old current earlier, or the stored links unchanged when none arrives. */
function mergeLinks({
	existing,
	link,
}: {
	existing: Presence | null;
	link: string | undefined;
}): Pick<Presence, "sessionId" | "earlierSessionIds"> {
	const sessionId = link ?? existing?.sessionId;
	if (link === undefined || link === existing?.sessionId) {
		return {
			...(sessionId !== undefined ? { sessionId } : {}),
			...(existing?.earlierSessionIds !== undefined ? { earlierSessionIds: [...existing.earlierSessionIds] } : {}),
		};
	}

	const earlierSessionIds = [
		...new Set([
			...(existing?.sessionId !== undefined ? [existing.sessionId] : []),
			...(existing?.earlierSessionIds ?? []),
		]),
	]
		.filter((id) => id !== link)
		.sort()
		.slice(-EARLIER_SESSION_IDS_MAX);
	return {
		sessionId: link,
		...(earlierSessionIds.length > 0 ? { earlierSessionIds } : {}),
	};
}
