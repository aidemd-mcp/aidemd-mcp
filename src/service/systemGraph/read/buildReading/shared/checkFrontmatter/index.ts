import type * as z from "zod";
import type { FormatProblem } from "@/types/systemGraph/read/index.js";
import describeIssue from "./describeIssue/index.js";

/** The result of checking frontmatter: the schema's output, or one problem per issue. */
export type CheckedFrontmatter<S extends z.ZodType> =
	| { kind: "valid"; value: z.output<S> }
	| { kind: "invalid"; problems: FormatProblem[] };

/**
 * Checks a raw frontmatter mapping against a schema. Each zod issue becomes one `invalid-field`
 * problem whose message `describeIssue` words and whose path is the issue's path as strings; an
 * unknown-keys issue becomes one problem per key, marked `unknown`, with the key at the end of the
 * path. A root-level issue has an empty path. The schema's wording is never restated here.
 */
export default function checkFrontmatter<S extends z.ZodType>({
	schema,
	frontmatter,
}: {
	schema: S;
	frontmatter: unknown;
}): CheckedFrontmatter<S> {
	const result = schema.safeParse(frontmatter);
	if (result.success) return { kind: "valid", value: result.data };

	const problems: FormatProblem[] = [];
	for (const issue of result.error.issues) {
		if (issue.code === "unrecognized_keys") {
			for (const key of issue.keys) {
				const path = [...issue.path, key];
				problems.push({
					rule: "invalid-field",
					message: describeIssue({ issue: { ...issue, path, keys: [key] }, frontmatter }),
					path: path.map(String),
					unknown: true,
				});
			}
			continue;
		}
		problems.push({ rule: "invalid-field", message: describeIssue({ issue, frontmatter }), path: issue.path.map(String), unknown: false });
	}
	return { kind: "invalid", problems };
}
