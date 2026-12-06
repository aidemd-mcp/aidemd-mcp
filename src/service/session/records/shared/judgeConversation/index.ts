import readTranscriptActivity from "@/service/session/records/shared/readTranscriptActivity/index.js";
import readClosingRecord from "@/service/session/records/shared/readClosingRecord/index.js";
import judgeLiveness from "@/service/session/records/shared/judgeLiveness/index.js";
import pickNewestPresence from "@/service/session/records/shared/judgeConversation/pickNewestPresence/index.js";
import type { ObserverEvent } from "@/service/session/records/shared/schema/index.js";
import type { Conversation, SessionLiveness } from "@/service/session/records/types/index.js";

/**
 * One judgement per conversation (brief commitments 23, 25, 133): every session
 * of a conversation reads the same presence. The newest presence of the
 * conversation speaks; its transcript activity and whether its transcript ends
 * in the session's own closing record are read in parallel, then handed to the
 * pure rule with the session's events, whose newest status line decides the
 * state. No ended mark is read. A transcript that cannot be read counts as
 * absent, so one bad file never fails the judgement. Nothing is written.
 */
export default async function judgeConversation({
	conversation,
	events,
	now,
}: {
	conversation: Conversation;
	events: ObserverEvent[];
	now: number;
}): Promise<SessionLiveness> {
	const presence = pickNewestPresence({ presences: conversation.presences });

	const [transcriptActivityAt, transcriptClosed] = await Promise.all([
		readTranscriptActivity({ transcriptPath: presence?.transcriptPath }),
		presence === null
			? false
			: readClosingRecord({ transcriptPath: presence.transcriptPath, claudeSessionId: presence.claudeSessionId }),
	]);

	return judgeLiveness({ events, presence, transcriptActivityAt, transcriptClosed, now });
}
