import type { HookEventName } from "@/service/session/records/types/index.js";

/**
 * One Claude Code hook input as read from stdin (brief commitments #87, #150): the
 * hook-input contract, which `parseHookInput` checks. Only the fields the hook reads
 * are named; extra fields are kept but never read.
 */
export type HookInput = {
	session_id: string;
	hook_event_name: string;
	transcript_path?: string;
	cwd?: string;
	reason?: string;
	source?: string;
	tool_name?: string;
	tool_input?: unknown;
	tool_response?: unknown;
} & { [key: string]: unknown };

/**
 * The conversation-log step one hook call asks for (plan: map every hook call to its status step):
 * `open` (SessionStart startup or resume), `clear` (SessionStart clear), `compacted` (SessionStart compact),
 * `close` (SessionEnd for a reason other than clear or resume), `reopen-prompt` (UserPromptSubmit),
 * `reopen-tool` (PostToolUse) and `none` (Stop, and SessionEnd for clear or resume: the conversation goes on).
 */
export type StatusStep = "open" | "clear" | "compacted" | "close" | "reopen-prompt" | "reopen-tool" | "none";

/** What a hook event means: the presence state to record (display only) and the status step to run (brief commitments #78, #92). */
export type HookMapping = {
	hookEvent: HookEventName;
	state: "working" | "waiting" | "ended";
	statusStep: StatusStep;
};
