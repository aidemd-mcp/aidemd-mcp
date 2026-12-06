import begin from "@/service/session/records/begin/index.js";
import { beginInputSchema } from "@/service/session/records/shared/schema/index.js";
import formatReply from "@/tools/session/begin/formatReply/index.js";
import formatVerdict from "@/tools/session/shared/formatVerdict/index.js";
import probePage from "@/tools/session/shared/probePage/index.js";
import runCheck from "@/tools/session/shared/runCheck/index.js";
import describeError from "@/util/describeError/index.js";

/**
 * Marks that this session ran /aide and runs the one-open-session check, answering with one line:
 * the begin part, the verdict, the page and the session tag (brief commitments 3, 5, 18, 39, 45).
 * Invalid input answers `not started: invalid input (<issues>)` with no check. No step starts a
 * process, and a HALT is never followed by any undo: the session stays started and open. Never
 * throws; an unexpected failure becomes the ERROR verdict text with its cause.
 */
export default async function orchestrationBegin({ root, input }: { root: string; input: unknown }): Promise<string> {
	try {
		// 1. Validate the reported fields; an invalid input is not recorded and not checked.
		const parsed = beginInputSchema.safeParse(input ?? {});
		if (!parsed.success) {
			const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
			return `not started: invalid input (${issues})`;
		}

		// 2. Record the /aide run in the conversation's log.
		const recorded = await begin({ projectRoot: root, details: parsed.data });

		// 3. The one-open-session check, whatever the record outcome.
		const { verdict, holders } = await runCheck({ projectRoot: root });

		// 4. Whether the page runs; it never changes the verdict.
		const page = await probePage({ projectRoot: root });

		// 5. The reply line.
		return formatReply({ begin: recorded, verdict, holders, page, sessionId: recorded.sessionId });
	} catch (error) {
		return formatVerdict({ verdict: { verdict: "error", cause: describeError({ error }) }, holders: [] });
	}
}
