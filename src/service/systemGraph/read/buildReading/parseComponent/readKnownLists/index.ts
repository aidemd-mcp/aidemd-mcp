import type { FormatProblem, KnownLists } from "@/types/systemGraph/read/index.js";

/**
 * Reads the lists a broken component's unchecked frontmatter still names, so a suspect item is held
 * back only when an unread list could hold the missing half. A list is known when the frontmatter is
 * a mapping, nothing is wrong with `role`, there is no unknown top-level field (it could be that list
 * misspelt) and nothing is wrong inside the list. A known list that is absent is empty. Every list is
 * null when `raw` is null, and a list that is not known is null.
 */
export default function readKnownLists({
	raw,
	problems,
}: {
	raw: Record<string, unknown> | null;
	problems: FormatProblem[];
}): KnownLists {
	if (raw === null) return { enqueues: null, dequeues: null, installs: null };

	const fieldProblems = problems.filter((problem) => problem.rule === "invalid-field");
	const roleIsWrong = fieldProblems.some((problem) => problem.path[0] === "role");
	const hasUnknownField = fieldProblems.some((problem) => problem.unknown && problem.path.length === 1);
	if (roleIsWrong || hasUnknownField) return { enqueues: null, dequeues: null, installs: null };

	const known = (list: keyof KnownLists): string[] | null => {
		if (fieldProblems.some((problem) => problem.path[0] === list)) return null;
		const items = raw[list];
		return Array.isArray(items) ? items.filter((item): item is string => typeof item === "string") : [];
	};
	return { enqueues: known("enqueues"), dequeues: known("dequeues"), installs: known("installs") };
}
