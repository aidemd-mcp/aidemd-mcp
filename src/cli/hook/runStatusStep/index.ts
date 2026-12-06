import openConversation from "@/service/session/records/openConversation/index.js";
import endConversation from "@/service/session/records/endConversation/index.js";
import reopenConversation from "@/service/session/records/reopenConversation/index.js";
import noteCompaction from "@/service/session/records/noteCompaction/index.js";
import joinClear from "@/service/session/records/joinClear/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import type { StatusStep } from "../types/index.js";

/**
 * Runs the one conversation-log step a hook call asks for, after its presence is written (brief
 * commitments 22, 33, 34, 38). `open` opens or continues the log; `clear` joins the new Claude id to
 * the conversation its process ran before and, when `joinClear` finds no source, opens the new id's
 * own log (fail-safe: its own log, read open); `compacted` notes the compaction; `close` closes the
 * log; `reopen-prompt` and `reopen-tool` reopen a closed log; `none` does nothing. The records
 * operations return values instead of throwing; a rejection that still escapes is swallowed, because
 * a hook must never fail the host.
 */
export default async function runStatusStep({
	projectKey,
	claudeSessionId,
	claudePid,
	step,
}: {
	projectKey: string;
	claudeSessionId: string;
	claudePid: number | null;
	step: StatusStep;
}): Promise<void> {
	try {
		switch (step) {
			case "open":
				await openConversation({ projectKey, claudeSessionId });
				return;
			case "clear": {
				const joined = await joinClear({ projectKey, claudeSessionId, claudePid });
				if (joined.outcome === "no-source") await openConversation({ projectKey, claudeSessionId });
				return;
			}
			case "compacted":
				await noteCompaction({ projectKey, claudeSessionId });
				return;
			case "close":
				await endConversation({ projectKey, claudeSessionId });
				return;
			case "reopen-prompt":
				await reopenConversation({
					projectKey,
					logId: await resolveLogId({ projectKey, claudeSessionId }),
					by: "prompt",
				});
				return;
			case "reopen-tool":
				await reopenConversation({
					projectKey,
					logId: await resolveLogId({ projectKey, claudeSessionId }),
					by: "tool_call",
				});
				return;
			case "none":
				return;
		}
	} catch {
		// A hook must never fail the host; the swallow is the contract.
	}
}
