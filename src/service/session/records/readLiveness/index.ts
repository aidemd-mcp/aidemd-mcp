import readPresence from "@/service/session/records/shared/readPresence/index.js";
import groupConversations from "@/service/session/records/shared/groupConversations/index.js";
import judgeConversation from "@/service/session/records/shared/judgeConversation/index.js";
import locateLog from "@/service/session/records/shared/locateLog/index.js";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { ObserverEvent } from "@/service/session/records/shared/schema/index.js";
import type { LivenessReport, SessionLiveness } from "@/service/session/records/types/index.js";

/**
 * The one composed liveness reader (brief commitments 23, 76, 96, 133): every
 * reader of the project (listing, archive, restore, the check, the observer)
 * asks here, so the page and the refusals never disagree. Reads the project's
 * presence once and groups it into conversations (a resumed conversation is one
 * conversation across its logs, #132), then judges each given session through
 * the conversation that holds its id (a session no presence links to is a
 * conversation of one), so every session of a conversation reads the same
 * presence. The unlinked conversations are those none of whose log ids was
 * asked about or exists, live or archived: a presence-only conversation, judged
 * on its own with no events. A conversation linked only to sessions that were
 * not asked about but exist is in neither result. Reads run in parallel and any
 * read failure degrades to "no presence" for that entry. It never writes.
 */
export default async function readLiveness({
	projectKey,
	sessions,
	now,
}: {
	projectKey: string;
	sessions: { sessionId: string; events: ObserverEvent[] }[];
	now: number;
}): Promise<LivenessReport> {
	// 1. One read of the project's presence; an unreadable folder counts as none.
	const presences: Presence[] = await readPresence({ projectKey }).catch(() => []);
	const conversations = groupConversations({ presences });

	// 2. A conversation is unlinked when none of its log ids was asked about or exists on disk.
	const asked = new Set(sessions.map(({ sessionId }) => sessionId));
	const unlinkedConversations = (
		await Promise.all(
			conversations.map(async (conversation) => {
				if (conversation.sessionIds.some((id) => asked.has(id))) return null;
				const places = await Promise.all(
					conversation.sessionIds.map((logId) => locateLog({ projectKey, logId })),
				);
				return places.every((place) => place === "missing") ? conversation : null;
			}),
		)
	).filter((conversation): conversation is NonNullable<typeof conversation> => conversation !== null);

	// 3. Judge every asked session and every unlinked conversation in parallel.
	const [judged, unlinked] = await Promise.all([
		Promise.all(
			sessions.map(async ({ sessionId, events }): Promise<[string, SessionLiveness]> => {
				const conversation = conversations.find(({ sessionIds }) => sessionIds.includes(sessionId)) ?? {
					sessionIds: [sessionId],
					claudeSessionIds: [],
					presences: [],
				};
				return [sessionId, await judgeConversation({ conversation, events, now })];
			}),
		),
		Promise.all(
			unlinkedConversations.map(async (conversation) => ({
				claudeSessionId: conversation.claudeSessionIds[0],
				liveness: await judgeConversation({ conversation, events: [], now }),
			})),
		),
	]);

	return { sessions: Object.fromEntries(judged), unlinked };
}
