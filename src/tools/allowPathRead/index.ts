import { z } from "zod";
import allow from "@/service/readAccess/allow/index.js";
import { LABEL_MAX, TEXT_MAX } from "@/service/session/records/shared/limits/index.js";
import formatReply from "./formatReply/index.js";

export const AllowPathReadInput = z
	.object({
		path: z.string().min(1),
		label: z.string().min(1).max(LABEL_MAX),
		reason: z.string(),
		details: z.string().max(TEXT_MAX).optional(),
	})
	.strict();

/**
 * Lets aide_discover and aide_read reach one named folder outside the project, read-only, for
 * this server process. Checks the agent's input, calls the read-access service and answers
 * allowed, already allowed, or which rule refused it. Bad input is answered as a refusal with
 * `isError`, never thrown, and nothing is allowed. It never judges whether the folder is related
 * to the project: that is the agent's reason to give.
 */
export default async function allowPathRead({ root, input }: { root: string; input: unknown }): Promise<{ text: string; isError: boolean }> {
	const parsed = AllowPathReadInput.safeParse(input);
	if (!parsed.success) {
		const issues = parsed.error.issues
			.map((issue) => (issue.path.length === 0 ? issue.message : `${issue.path.join(".")}: ${issue.message}`))
			.join("; ");
		return { text: `Not allowed: invalid input (${issues}). Nothing was allowed.`, isError: true };
	}

	const { path, label, reason, details } = parsed.data;
	return formatReply(await allow({ projectRoot: root, path, label, reason, details }));
}
