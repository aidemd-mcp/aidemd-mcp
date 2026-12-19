import type * as z from "zod";

/** True when the frontmatter holds no value at the path: a key on the way is absent, or the last one is undefined. */
function holdsNothing({ frontmatter, path }: { frontmatter: unknown; path: PropertyKey[] }): boolean {
	let value = frontmatter;
	for (const step of path) {
		if (typeof value !== "object" || value === null) return true;
		value = (value as Record<PropertyKey, unknown>)[step];
	}
	return value === undefined;
}

/** The first message of each branch of a union that refused the value, without repeats. */
function branchMessages(issue: z.core.$ZodIssue): string[] {
	if (issue.code !== "invalid_union") return [];
	const firsts = issue.errors.flatMap((branch) => (branch[0] === undefined ? [] : [branch[0].message]));
	return [...new Set(firsts)];
}

/**
 * Words one zod issue as a message that names the field, from the issue and the frontmatter alone,
 * so nothing about the format is written here. The field is the issue's path joined with dots; an
 * unknown-keys issue must already carry the one key at the end of its path. A frontmatter that
 * holds no value at that path is "missing"; an unknown key is "not a field of the format"; a union
 * whose branches all refused the value gets the first message of each branch, joined with " or ";
 * anything else gets the issue's own message after the field.
 */
export default function describeIssue({ issue, frontmatter }: { issue: z.core.$ZodIssue; frontmatter: unknown }): string {
	const field = issue.path.join(".");
	if (issue.code === "unrecognized_keys") return `\`${field}\` is not a field of the format.`;
	if (holdsNothing({ frontmatter, path: issue.path })) return `\`${field}\` is missing.`;

	const branches = branchMessages(issue);
	return `\`${field}\`: ${branches.length > 0 ? branches.join(" or ") : issue.message}`;
}
