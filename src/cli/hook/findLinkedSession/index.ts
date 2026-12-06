import type { HookInput } from "../types/index.js";
import parseSessionTag from "@/service/session/records/shared/parseSessionTag/index.js";

const SESSION_TOOL_SUFFIXES = ["__aide_session_event", "__aide_orchestration_begin"];

/**
 * Finds the observer session a PostToolUse reply names: only for a tool whose
 * name ends with `__aide_session_event` or `__aide_orchestration_begin` (whatever
 * the server or plugin prefix), it reads the `[observer-session <id>]` tag out of
 * the reply (brief commitment #90). This is the fallback link for a `/clear` that
 * found no source. Null for any other event, tool or reply without the tag.
 */
export default function findLinkedSession(input: HookInput): string | null {
	if (input.hook_event_name !== "PostToolUse") return null;
	const toolName = input.tool_name;
	if (toolName === undefined || !SESSION_TOOL_SUFFIXES.some((suffix) => toolName.endsWith(suffix))) return null;
	const text = JSON.stringify(input.tool_response);
	if (text === undefined) return null;
	return parseSessionTag(text);
}
