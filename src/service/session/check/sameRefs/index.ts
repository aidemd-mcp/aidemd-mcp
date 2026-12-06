import type { SessionRef } from "@/service/session/types/index.js";

/** The text a ref is compared by: `s:<sessionId>` for a log, `c:<claudeSessionId>` for a presence-only conversation. */
function refKey(ref: SessionRef): string {
	return "sessionId" in ref ? `s:${ref.sessionId}` : `c:${ref.claudeSessionId}`;
}

/**
 * Whether two lists of session refs name the same sessions, regardless of order.
 * A ref's key is `s:<sessionId>` or `c:<claudeSessionId>`; duplicates within a list count once.
 */
export default function sameRefs({ a, b }: { a: SessionRef[]; b: SessionRef[] }): boolean {
	const left = new Set(a.map(refKey));
	const right = new Set(b.map(refKey));
	if (left.size !== right.size) return false;
	for (const key of left) {
		if (!right.has(key)) return false;
	}
	return true;
}
