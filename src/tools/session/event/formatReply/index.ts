import type { RecordOutcome } from "@/service/session/records/types/index.js";
import formatSessionTag from "@/service/session/records/shared/formatSessionTag/index.js";
import type { CheckVerdict } from "@/service/session/types/index.js";
import formatPage from "@/tools/session/shared/formatPage/index.js";
import formatVerdict from "@/tools/session/shared/formatVerdict/index.js";
import type { DescribedHolder, PagePart } from "@/tools/session/shared/types/index.js";

/** The record part of the reply per `logged` value (brief commitment 39); `detail` is empty when absent. */
const RECORD_TEXT: Record<RecordOutcome["logged"], (detail: string | undefined) => string> = {
	written: () => "recorded",
	"write-failed": (detail) => (detail ? `not recorded (${detail})` : "not recorded"),
	invalid: (detail) => (detail ? `not recorded: invalid event (${detail})` : "not recorded: invalid event"),
	"start-refused": () => "refused: aide_orchestration_begin records that this session ran /aide; nothing recorded",
	"move-refused": () => "refused: a move is recorded by aide_move itself, never reported; nothing recorded",
	"allow-refused": () => "refused: a folder allow is recorded by aide_allow_path_read itself, never reported; nothing recorded",
};

/** Outcomes whose event was meant for the page, so whether it arrived is worth saying. */
const REPORTS_DELIVERY: ReadonlySet<RecordOutcome["logged"]> = new Set(["written", "write-failed"]);

/**
 * The one reply line of `aide_session_event` (brief commitment 39): the record part, `reopened this
 * closed session` when the report brought its session back, `page received it` / `page did not receive it`
 * for an event meant for the page, the verdict, the page, then the session tag, joined by `; `.
 */
export default function formatReply({
	outcome,
	verdict,
	holders,
	page,
}: {
	outcome: RecordOutcome;
	verdict: CheckVerdict;
	holders: DescribedHolder[];
	page: PagePart;
}): string {
	const parts = [RECORD_TEXT[outcome.logged](outcome.detail)];
	if (outcome.reopened) parts.push("reopened this closed session");
	if (REPORTS_DELIVERY.has(outcome.logged)) parts.push(outcome.delivered ? "page received it" : "page did not receive it");
	parts.push(formatVerdict({ verdict, holders }), formatPage({ page }));
	return `${parts.join("; ")} ${formatSessionTag(outcome.sessionId)}`;
}
