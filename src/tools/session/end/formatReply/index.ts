import type { EndReply } from "@/tools/session/end/types/index.js";

/**
 * Turns a close outcome into the one line of `aide_session_end` (brief commitment 39):
 * `closed <id>`, `<id> is already closed; nothing changed`, `refused: <id> is this session's own
 * conversation; it closes through its own window`, `unknown session <id>`, `invalid id: <detail>`
 * and `not closed (<detail>)`. The wording is exact; the agent relays it to the user.
 */
export default function formatReply(reply: EndReply): string {
	switch (reply.outcome) {
		case "closed":
			return `closed ${reply.id}`;
		case "already-closed":
			return `${reply.id} is already closed; nothing changed`;
		case "own-session":
			return `refused: ${reply.id} is this session's own conversation; it closes through its own window`;
		case "unknown":
			return `unknown session ${reply.id}`;
		case "invalid-id":
			return `invalid id: ${reply.detail ?? "not a session id"}`;
		case "failed":
			return `not closed (${reply.detail ?? "unknown cause"})`;
	}
}
