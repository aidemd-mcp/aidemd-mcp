import formatSessionTag from "@/service/session/records/shared/formatSessionTag/index.js";
import type { CheckVerdict } from "@/service/session/types/index.js";
import formatPage from "@/tools/session/shared/formatPage/index.js";
import formatVerdict from "@/tools/session/shared/formatVerdict/index.js";
import type { DescribedHolder, PagePart } from "@/tools/session/shared/types/index.js";
import type { BeginPart } from "@/tools/session/begin/types/index.js";

/** The begin part of the reply per outcome (brief commitment 39); `detail` is the records' reason for a failed write. */
const BEGIN_TEXT: Record<BeginPart["outcome"], (detail: string | undefined) => string> = {
	recorded: () => "orchestration began",
	"already-began": () => "orchestration already began in this session; nothing recorded",
	"write-failed": (detail) => (detail ? `not recorded (${detail})` : "not recorded"),
};

/**
 * The one reply line of `aide_orchestration_begin` (brief commitment 39): the begin part, the verdict,
 * the page, then the session tag the hook links the Claude session by, joined by `; `.
 */
export default function formatReply({
	begin,
	verdict,
	holders,
	page,
	sessionId,
}: {
	begin: BeginPart;
	verdict: CheckVerdict;
	holders: DescribedHolder[];
	page: PagePart;
	sessionId: string;
}): string {
	const parts = [BEGIN_TEXT[begin.outcome](begin.detail), formatVerdict({ verdict, holders }), formatPage({ page })];
	return `${parts.join("; ")} ${formatSessionTag(sessionId)}`;
}
