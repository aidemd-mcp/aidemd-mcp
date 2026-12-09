import { priority as prioritySchema, readPriority, readTitle } from "@aidemd-mcp/brain-md-contract/kanban";
import checkNote from "@/service/observer/kanban/shared/checkNote/index.js";
import type { BoardTask, TaskFolderId } from "@/service/observer/kanban/types/index.js";

/** The priority of a note that fails the contract and names none it accepts: the contract's `readPriority` default for a note that has no `Task` record. */
const DEFAULT_PRIORITY = "p2";

/** Coerces the frontmatter `tags` value to strings: a list keeps its strings, one string becomes one tag. */
function toTags(value: unknown): string[] {
	if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string");
	if (typeof value === "string") return [value.replace(/^#/, "")];
	return [];
}

/** Renders a frontmatter timestamp (`updated`, `created`) as a string; YAML may have parsed it into a Date. */
function toTimestamp(value: unknown): string | undefined {
	if (value instanceof Date) return value.toISOString().slice(0, 19);
	if (typeof value === "string") return value;
	return undefined;
}

/** Reads a frontmatter value as a non-empty string; undefined for anything else. */
function toNonEmptyString(value: unknown): string | undefined {
	return typeof value === "string" && value !== "" ? value : undefined;
}

/** Coerces a frontmatter slug list: a list keeps its non-empty strings, one string becomes one item; undefined when nothing is left. */
function toSlugList(value: unknown): string[] | undefined {
	const entries = Array.isArray(value) ? value : [value];
	const slugs = entries.filter((entry): entry is string => typeof entry === "string" && entry !== "");
	return slugs.length > 0 ? slugs : undefined;
}

/** Renders the frontmatter `target` as a string; a YAML date becomes `YYYY-MM-DD`. */
function toTarget(value: unknown): string | undefined {
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	return toNonEmptyString(value);
}

/**
 * Builds the readable task from a parsed frontmatter mapping and the note's body. The board contract
 * decides whether the note matches brain-md's format, its title (the body's first-line `# ` heading,
 * else the slug) and its priority; a note that fails still shows, with a missing or unknown priority
 * as p2 and the other fields taking the coercions above and left out when empty, and carries the
 * `off-format` mark and the contract's reasons. Never throws.
 */
export default function buildBoardTask({
	slug,
	column,
	data,
	body,
	inSession,
}: {
	slug: string;
	column: TaskFolderId;
	data: Record<string, unknown>;
	body: string;
	inSession: boolean;
}): BoardTask {
	const checked = checkNote({ address: { kind: "task", place: column, slug }, frontmatter: data, body });
	const [record] = checked.tasks;
	const issues = checked.invalid[0]?.issues;
	const parsedPriority = prioritySchema.safeParse(data.priority);
	const priority = record ? readPriority(record) : parsedPriority.success ? parsedPriority.data : DEFAULT_PRIORITY;
	const updated = toTimestamp(data.updated);
	const created = toTimestamp(data.created);
	const sprint = toNonEmptyString(data.sprint);
	const epic = toNonEmptyString(data.epic);
	const blockedBy = toSlugList(data["blocked-by"]);
	const related = toSlugList(data.related);
	const target = toTarget(data.target);

	return {
		state: "readable",
		slug,
		column,
		title: readTitle(body) ?? slug,
		priority,
		...(typeof data.type === "string" && data.type !== "" ? { type: data.type } : {}),
		tags: toTags(data.tags),
		...(updated !== undefined ? { updated } : {}),
		...(created !== undefined ? { created } : {}),
		inSession,
		...(sprint !== undefined ? { sprint } : {}),
		...(epic !== undefined ? { epic } : {}),
		...(blockedBy !== undefined ? { blockedBy } : {}),
		...(related !== undefined ? { related } : {}),
		...(target !== undefined ? { target } : {}),
		...(issues ? { marks: ["off-format" as const], contractIssues: issues } : {}),
	};
}
