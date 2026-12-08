import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The tool name an aide-observer skill written for the old observer tools calls. The one place in code that names it: it detects, it never maps. */
const OLD_TOOL_NAME = "aide_observer_start";

/** What the server tells the agent when the project's skills still call the old tools. */
const UPGRADE_NOTE =
	"This project's AIDE skills are older than this server: they still call aide_observer_start, which it no longer has. Before running /aide, run the aide-upgrade skill and follow it to the end, then ask the user to start a new session. The old aide-observer skill's stop for missing observer tools does not apply while upgrading.";

/**
 * Builds the startup note for a project whose installed aide-observer skill still
 * calls the old observer tools: the note text when `<root>/.claude/skills/aide-observer/SKILL.md`
 * names `aide_observer_start`, else null. Reads that one file only (never the
 * outdated check of `aide_info`). A missing or unreadable file means the project
 * has no old skill to warn about, so the answer is null.
 */
export default async function readUpgradeNote({ root }: { root: string }): Promise<string | null> {
	let skill: string;
	try {
		skill = await readFile(join(root, ".claude", "skills", "aide-observer", "SKILL.md"), "utf-8");
	} catch {
		return null;
	}
	return skill.includes(OLD_TOOL_NAME) ? UPGRADE_NOTE : null;
}
