import type { SessionRef } from "@/service/session/types/index.js";

/** Words a hold's holders as their short ids (the first 8 characters of each log or conversation id), joined by ", ". */
export default function shortRefs({ holders }: { holders: SessionRef[] }): string {
	return holders.map((ref) => ("sessionId" in ref ? ref.sessionId : ref.claudeSessionId).slice(0, 8)).join(", ");
}
