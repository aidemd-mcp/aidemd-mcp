import { component as componentSchema } from "@/schemas/systemGraph/index.js";
import type { KeyPath } from "@/types/systemGraph/index.js";
import type { FormatProblem, Issue, ParsedComponent, SourceFile } from "@/types/systemGraph/read/index.js";
import parseDocument from "../shared/parseDocument/index.js";
import deriveKeyPath from "./deriveKeyPath/index.js";
import findCommonProblems from "./findCommonProblems/index.js";
import readKnownLists from "./readKnownLists/index.js";

/**
 * Parses one `component.aide`: its key path comes from the file's folders, its frontmatter is checked
 * with the `component` schema. A value gives a `ComponentNode` (the key path plus every field); none
 * gives a `BrokenNode` and the lists `readKnownLists` can still read. A body that is not blank is
 * `component-body`, and the node stays as read. Every issue carries the component's key path, and an
 * `invalid-field` names its field by the problem's path joined with dots (`provides.0.kind`). When
 * `role` itself is missing or wrong the schema reports nothing else, so the problems are the one
 * about `role` followed by what `findCommonProblems` finds wrong whatever the role is. Pure: the
 * text is already read.
 */
export default function parseComponent({ source }: { source: SourceFile }): ParsedComponent {
	const keyPath = deriveKeyPath({ file: source.path });
	const document = parseDocument({ source, schema: componentSchema });

	const problems = withCommonProblems({ problems: document.problems, raw: document.raw });
	const issues: Issue[] = problems.map((problem) => toIssue({ problem, file: source.path, keyPath }));
	if (document.body !== null && document.body.trim() !== "") {
		issues.push({
			kind: "broken-rule",
			rule: "component-body",
			file: source.path,
			component: keyPath,
			message: "A component file is frontmatter only; this one has a body.",
		});
	}

	if (document.value === null) {
		return {
			node: { keyPath, broken: true },
			knownLists: readKnownLists({ raw: document.raw, problems }),
			issues,
		};
	}
	return { node: { keyPath, ...document.value }, knownLists: null, issues };
}

/** The problems with those every role shares added behind the one about `role`, when `role` is what is wrong. */
function withCommonProblems({ problems, raw }: { problems: FormatProblem[]; raw: Record<string, unknown> | null }): FormatProblem[] {
	const roleProblems = problems.filter((problem) => problem.rule === "invalid-field" && problem.path[0] === "role");
	if (raw === null || roleProblems.length === 0) return problems;
	return [...roleProblems, ...findCommonProblems({ raw })];
}

/** One format problem as an issue about a component's file: `invalid-field` names the field by its dotted path. */
function toIssue({ problem, file, keyPath }: { problem: FormatProblem; file: string; keyPath: KeyPath }): Issue {
	if (problem.rule === "invalid-field") {
		return {
			kind: "broken-rule",
			rule: "invalid-field",
			file,
			component: keyPath,
			message: problem.message,
			field: problem.path.join("."),
		};
	}
	return { kind: "broken-rule", rule: problem.rule, file, component: keyPath, message: problem.message };
}
