import type { HookInput, HookMapping, StatusStep } from "../types/index.js";

/** The status step a SessionStart asks for, by its `source`: clear and compact have their own; anything else, absent or unknown, opens. */
function stepForSessionStart(source: string | undefined): StatusStep {
	if (source === "clear") return "clear";
	if (source === "compact") return "compacted";
	return "open";
}

/**
 * Maps a hook input to the presence it records and the status step it asks for
 * (brief commitments #78, #92, plan step 1). Presence: SessionStart,
 * UserPromptSubmit and PostToolUse are `working`; Stop is `waiting`; SessionEnd is
 * `ended` (display only). Status step: SessionStart by its `source` (startup,
 * resume or unknown open, clear joins, compact notes compaction), SessionEnd
 * closes unless its reason is `clear` or `resume` (the conversation goes on under
 * the same or a new id, so no line is written), UserPromptSubmit and PostToolUse
 * reopen, Stop does nothing. Any other event name returns null.
 */
export default function mapHookEvent(input: HookInput): HookMapping | null {
	switch (input.hook_event_name) {
		case "SessionStart":
			return { hookEvent: "SessionStart", state: "working", statusStep: stepForSessionStart(input.source) };
		case "UserPromptSubmit":
			return { hookEvent: "UserPromptSubmit", state: "working", statusStep: "reopen-prompt" };
		case "PostToolUse":
			return { hookEvent: "PostToolUse", state: "working", statusStep: "reopen-tool" };
		case "Stop":
			return { hookEvent: "Stop", state: "waiting", statusStep: "none" };
		case "SessionEnd":
			return {
				hookEvent: "SessionEnd",
				state: "ended",
				statusStep: input.reason === "clear" || input.reason === "resume" ? "none" : "close",
			};
		default:
			return null;
	}
}
