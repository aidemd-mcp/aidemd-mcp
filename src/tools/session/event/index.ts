import record from "@/service/session/records/record/index.js";
import formatReply from "@/tools/session/event/formatReply/index.js";
import formatVerdict from "@/tools/session/shared/formatVerdict/index.js";
import probePage from "@/tools/session/shared/probePage/index.js";
import runCheck from "@/tools/session/shared/runCheck/index.js";
import describeError from "@/util/describeError/index.js";

/**
 * Records one pipeline event and answers with one line: the record part, the verdict, the page and the
 * session tag (brief commitments 7, 39). The recorder validates with the shared schema, so there is one
 * schema in one place. The check runs on every report, whatever the record outcome. No step starts a
 * process. Never throws; an unexpected failure becomes the ERROR verdict text with its cause.
 */
export default async function event({ root, input }: { root: string; input: unknown }): Promise<string> {
	try {
		// 1. Record the event; `record` never throws, every outcome is a value.
		const outcome = await record({ projectRoot: root, input });

		// 2. The one-open-session check, whatever the record outcome.
		const { verdict, holders } = await runCheck({ projectRoot: root });

		// 3. Whether the page runs; it never changes the verdict.
		const page = await probePage({ projectRoot: root });

		// 4. The reply line.
		return formatReply({ outcome, verdict, holders, page });
	} catch (error) {
		return formatVerdict({ verdict: { verdict: "error", cause: describeError({ error }) }, holders: [] });
	}
}
