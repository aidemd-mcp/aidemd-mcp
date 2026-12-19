import { system as systemSchema } from "@/schemas/systemGraph/index.js";
import type { BrokenSystem, FormatProblem, Issue, SourceFile, SystemIntent } from "@/types/systemGraph/read/index.js";
import parseDocument from "../shared/parseDocument/index.js";
import parseStrategy from "./parseStrategy/index.js";

/** The system file as read: the system, or the broken mark with the sequences that could be read, and every issue found. */
export type ParsedSystem = { system: SystemIntent | BrokenSystem; issues: Issue[] };

/**
 * Parses `system.aide`: its frontmatter is checked with the `system` schema, then its body with
 * `parseStrategy` whenever there is a body. A value gives a `SystemIntent`; none gives a
 * `BrokenSystem`; both carry the sequences that could be read. A file with no readable frontmatter
 * gets that one issue and nothing about its body. Pure: the text is already read.
 */
export default function parseSystem({ source }: { source: SourceFile }): ParsedSystem {
	const document = parseDocument({ source, schema: systemSchema });
	const issues: Issue[] = document.problems.map((problem) => toIssue({ problem, file: source.path }));

	const body = document.body === null ? { strategy: [], issues: [] } : parseStrategy({ file: source.path, body: document.body });
	issues.push(...body.issues);

	if (document.value === null) return { system: { broken: true, strategy: body.strategy }, issues };
	return { system: { ...document.value, strategy: body.strategy }, issues };
}

/** One format problem as an issue about the system file: `invalid-field` names the field by its dotted path. */
function toIssue({ problem, file }: { problem: FormatProblem; file: string }): Issue {
	if (problem.rule === "invalid-field") {
		return { kind: "broken-rule", rule: "invalid-field", file, message: problem.message, field: problem.path.join(".") };
	}
	return { kind: "broken-rule", rule: problem.rule, file, message: problem.message };
}
