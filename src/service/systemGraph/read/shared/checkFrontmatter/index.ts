import type * as z from "zod";
import type { Fault } from "@/types/systemGraph/legacy/index.js";

/** The result of checking frontmatter: the schema's output, or one fault per issue. */
export type CheckedFrontmatter<S extends z.ZodType> =
	| { kind: "valid"; value: z.output<S> }
	| { kind: "invalid"; faults: Fault[] };

/**
 * Checks a raw frontmatter mapping against a schema. Each zod issue becomes one `invalid-field` fault
 * carrying the issue's own message and its path as a dotted `field`; an unknown-keys issue becomes one
 * fault per key. A root-level issue has no `field`. The schema's wording is never restated here.
 */
export default function checkFrontmatter<S extends z.ZodType>({
	schema,
	frontmatter,
	file,
}: {
	schema: S;
	frontmatter: unknown;
	file: string;
}): CheckedFrontmatter<S> {
	const result = schema.safeParse(frontmatter);
	if (result.success) return { kind: "valid", value: result.data };

	const faults: Fault[] = [];
	for (const issue of result.error.issues) {
		if (issue.code === "unrecognized_keys") {
			for (const key of issue.keys) {
				faults.push({
					file,
					rule: "invalid-field",
					field: [...issue.path, key].map(String).join("."),
					message: `Unknown field: the format has no ${key}.`,
				});
			}
			continue;
		}
		const field = issue.path.map(String).join(".");
		faults.push({ file, rule: "invalid-field", ...(field ? { field } : {}), message: issue.message });
	}
	return { kind: "invalid", faults };
}
