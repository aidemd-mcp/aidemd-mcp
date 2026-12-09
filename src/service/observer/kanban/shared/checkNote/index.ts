import { buildPath, readBoard } from "@aidemd-mcp/brain-md-contract/kanban";
import type { Place, ProjectBoard } from "@aidemd-mcp/brain-md-contract/kanban";

/**
 * The project tag the check builds its address with. It only gives the contract a vault path to
 * classify the note by and is never compared with the note's own `project` field (the contract's
 * `readBoard` does not), so the real kanban tag need not be threaded through every reader.
 */
const CHECK_PROJECT = "project";

/** Where a note sits on the board: the contract's address without its project. */
type NoteAddress =
	| { kind: "task"; place: Place; slug: string }
	| { kind: "sprint"; name: string }
	| { kind: "epic"; slug: string };

/**
 * Runs one note through brain-md's board contract and returns its answer: a passing note is the
 * one entry of `tasks`, `sprints` or `epics`, a failing one the one entry of `invalid` carrying
 * the contract's issues. Exactly one of the four lists holds one entry. Pure, no filesystem; never throws.
 */
export default function checkNote({
	address,
	frontmatter,
	body,
}: {
	address: NoteAddress;
	frontmatter: Record<string, unknown>;
	body: string;
}): ProjectBoard {
	const path = buildPath({ address: { ...address, project: CHECK_PROJECT } });
	return readBoard({ project: CHECK_PROJECT, notes: [{ path, frontmatter, body }] });
}
