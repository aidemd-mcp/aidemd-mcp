import type { CheckVerdict } from "@/service/session/types/index.js";
import type { DescribedHolder } from "@/tools/session/shared/types/index.js";

/**
 * The verdict part of a reply, in the exact words of brief commitment 39: `clean`, `HALT` with one entry
 * per holder, or `ERROR`. The agent branches on the leading word. `holders` is read only for a halt.
 */
export default function formatVerdict({
	verdict,
	holders,
}: {
	verdict: CheckVerdict;
	holders: DescribedHolder[];
}): string {
	switch (verdict.verdict) {
		case "clean":
			return "clean: no other session of this project is open";
		case "halt":
			return `HALT: this session is started and open, and another session of this project is open: ${holders.map(describeHolder).join(" | ")}. One of the two must be closed before work continues in either. Do not call aide_orchestration_begin again; tell the user, wait, and keep reporting with aide_session_event.`;
		case "error":
			return `ERROR: the session records could not be read (${verdict.cause}); the check did not run`;
	}
}

/** `<id> (session|conversation): <state>, last activity <ISO | unknown>, pipeline <name | none>, phase <phase | none>[, its transcript shows it finished]`. */
function describeHolder({ ref, logId, liveness, pipeline, phase }: DescribedHolder): string {
	const refId = "sessionId" in ref ? ref.sessionId : ref.claudeSessionId;
	const name = logId === null ? `${refId} (conversation)` : `${logId} (session)`;
	const state =
		liveness.state === "waiting"
			? "waiting on the user"
			: liveness.maybeStuck
				? `quiet ${liveness.quietMinutes} min, maybe stuck`
				: "working";
	const finished = liveness.transcriptClosed ? ", its transcript shows it finished" : "";
	return `${name}: ${state}, last activity ${liveness.lastActivityAt ?? "unknown"}, pipeline ${pipeline ?? "none"}, phase ${phase ?? "none"}${finished}`;
}
