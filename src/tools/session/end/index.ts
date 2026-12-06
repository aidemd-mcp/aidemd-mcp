import { z } from "zod";
import close from "@/service/session/records/close/index.js";
import formatReply from "@/tools/session/end/formatReply/index.js";
import callerOf from "@/tools/session/shared/callerOf/index.js";
import describeError from "@/util/describeError/index.js";

/**
 * The tool's input: one session id, a log id or a Claude session id of this project. Strict, so a
 * stray key is refused instead of silently ignored.
 */
export const EndSessionInput = z.object({ sessionId: z.string().min(1) }).strict();

/**
 * Closes another session of the project: appends its one `closed { other_session }` line and
 * deletes nothing (brief commitments 10, 39, 40). It acts when called: the user's yes is asked for
 * by the agent, not checked here. The caller's own conversation is refused. An input that fails the
 * schema answers `invalid id: <issues>`; a thrown failure answers `not closed (<detail>)`. Never throws.
 */
export default async function endSession({ root, input }: { root: string; input: unknown }): Promise<string> {
	// 1. Validate the one field.
	const parsed = EndSessionInput.safeParse(input);
	if (!parsed.success) {
		const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
		return formatReply({ outcome: "invalid-id", id: "", detail: issues });
	}
	const id = parsed.data.sessionId;

	try {
		// 2. Who is calling, so its own conversation is refused.
		const caller = await callerOf();

		// 3. Close the named session and say what happened.
		const outcome = await close({
			projectRoot: root,
			id,
			byLogId: caller.logId,
			callerClaudeSessionId: caller.claudeSessionId,
		});
		return formatReply(outcome);
	} catch (failure) {
		return formatReply({ outcome: "failed", id, detail: describeError({ error: failure }) });
	}
}
