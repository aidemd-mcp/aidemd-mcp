/**
 * The one list of AIDE tool names the server registers. It imports nothing
 * (no SDK, no tool, no service), so the telemetry modules and the composition
 * can read it without loading a tool.
 */
const toolNames = [
	"aide_discover",
	"aide_read",
	"aide_allow_path_read",
	"aide_scaffold",
	"aide_cleanup",
	"aide_move",
	"aide_discard",
	"aide_frontmatter",
	"aide_validate",
	"aide_upgrade",
	"aide_info",
	"aide_brain",
	"aide_init",
	"aide_inspect",
	"aide_orchestration_begin",
	"aide_session_event",
	"aide_session_end",
] as const;

/** One registered AIDE tool name, derived from the list. */
export type ToolName = (typeof toolNames)[number];

export default toolNames;
