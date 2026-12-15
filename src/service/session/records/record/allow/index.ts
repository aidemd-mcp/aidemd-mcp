import type { AllowReason } from "@/types/readAccess/index.js";
import { allowedInputSchema } from "../../shared/schema/index.js";
import type { AllowOutcome } from "../../types/index.js";
import resolveConversation from "../session/resolveConversation/index.js";
import hasBegun from "../shared/hasBegun/index.js";
import store from "../store/index.js";

/**
 * Record a kept folder allow as a `folder_allowed` event holding the real
 * folder path, label, reason and details exactly as given. Only the allow
 * operation calls it: an agent's report of the kind is refused by `record`.
 * Nothing is written unless the session's log holds an `orchestration_began`
 * (`not-started`), fields that fail `allowedInputSchema` are `invalid`, and a
 * closed session neither stops it nor is reopened by it: the allow arrives
 * through a tool call whose own hook appends the reopening. The line is on
 * disk before the observer hears of it. It never throws.
 */
export default async function allow({
	projectRoot,
	folder,
	label,
	reason,
	details,
}: {
	projectRoot: string;
	folder: string;
	label: string;
	reason: AllowReason;
	details?: string;
}): Promise<AllowOutcome> {
	// 1. Only a session that ran /aide records.
	const session = await resolveConversation();
	if (!(await hasBegun({ projectRoot, session }))) {
		return { logged: "not-started", delivered: false };
	}
	session.beganRecorded = true;

	// 2. Validate the fields; details is added only when given, never invented.
	const parsed = allowedInputSchema.safeParse({
		kind: "folder_allowed",
		path: folder,
		label,
		reason,
		...(details === undefined ? {} : { details }),
	});
	if (!parsed.success) return { logged: "invalid", delivered: false };

	// 3. Stamp, append, post.
	const stored = await store({ projectRoot, event: parsed.data });
	return { logged: stored.written ? "written" : "write-failed", delivered: stored.delivered };
}
