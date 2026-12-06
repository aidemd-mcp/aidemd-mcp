import type { CloseOutcome } from "@/service/session/records/types/index.js";

/**
 * What `formatReply` turns into the one reply line of `aide_session_end`: the records' close
 * outcome. A thrown failure in the tool is mapped onto its `failed` variant by the orchestrator.
 */
export type EndReply = CloseOutcome;
