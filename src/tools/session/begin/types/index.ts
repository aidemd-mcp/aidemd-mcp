import type { BeginInput } from "@/service/session/records/shared/schema/index.js";
import type { BeginOutcome } from "@/service/session/records/types/index.js";

/** What `aide_orchestration_begin` is called with: the two reported fields, exactly the records' schema. */
export type StartInput = BeginInput;

/** What recording the begin gave back: the records' outcome, which names the session and says why a write failed. */
export type BeginPart = Pick<BeginOutcome, "outcome" | "detail">;
