/**
 * The telemetry notice, shared verbatim by the observer page, init output and
 * `aidemd-mcp telemetry status` so every surface tells the user the same thing.
 */
const noticeText =
  "AIDEMD sends one usage ping a day, for a finished UTC day, once you have seen this notice: its format version, a random install id that can't be traced back to you, the UTC day, your AIDEMD version, how AIDEMD was launched, your operating system and Node version, and counts of AIDE sessions, pipeline phases and how long phases took, QA results, AIDE tool calls, server starts by agent (Claude Code, Cursor or other), session lengths, phases per session, the number of projects and sessions per project. The listener derives your country from your address on arrival and never stores or logs the address. Never sent: paths, project keys, project, task, module or file names, prompts, code, commit hashes, tool arguments, refusal reasons, error text, hostnames or your agent's client name. Nothing has been sent yet. Turn it off: `aidemd-mcp telemetry off`, AIDEMD_TELEMETRY_DISABLED=1 or DO_NOT_TRACK=1. See exactly what would be sent: `aidemd-mcp telemetry status`.";

export default noticeText;
