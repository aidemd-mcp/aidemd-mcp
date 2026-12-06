import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { Conversation } from "@/service/session/records/types/index.js";

/**
 * The log ids a presence is linked to: the current one (its `sessionId`, else the log named by its
 * Claude id, brief commitment 29) and every earlier one.
 */
function linksOf(presence: Presence): string[] {
	return [presence.sessionId ?? presence.claudeSessionId, ...(presence.earlierSessionIds ?? [])];
}

/**
 * Groups a project's presence records into conversations (brief commitments
 * 29, 132, 133), pure. Every presence is linked: to its `sessionId`, else to
 * the log its Claude id names, so a conversation that has presence and no
 * `sessionId` still groups with its log. Presences that share any log id are
 * one conversation, transitively: a `/clear` gives one log several Claude ids
 * and a resume gives one Claude id several logs. Output is ordered by the first
 * log id; ids inside a conversation ascend and appear once.
 */
export default function groupConversations({ presences }: { presences: Presence[] }): Conversation[] {
	// 1. Fold each presence into the groups it shares an id with.
	let groups: { sessionIds: Set<string>; presences: Presence[] }[] = [];
	for (const presence of presences) {
		const links = linksOf(presence);
		const touched = groups.filter((group) => links.some((id) => group.sessionIds.has(id)));
		groups = groups.filter((group) => !touched.includes(group));
		groups.push({
			sessionIds: new Set([...touched.flatMap((group) => [...group.sessionIds]), ...links]),
			presences: [...touched.flatMap((group) => group.presences), presence],
		});
	}

	// 2. Normalise to ascending ids and order the groups by their first log id.
	return groups
		.map(
			({ sessionIds, presences: members }): Conversation => ({
				sessionIds: [...sessionIds].sort(),
				claudeSessionIds: [...new Set(members.map((member) => member.claudeSessionId))].sort(),
				presences: [...members].sort((a, b) => a.claudeSessionId.localeCompare(b.claudeSessionId)),
			}),
		)
		.sort((a, b) => a.sessionIds[0].localeCompare(b.sessionIds[0]));
}
