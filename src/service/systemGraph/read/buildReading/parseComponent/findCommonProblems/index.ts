import { project, queue, subcomponent } from "@/schemas/systemGraph/index.js";
import type { FormatProblem } from "@/types/systemGraph/read/index.js";
import checkFrontmatter from "../../shared/checkFrontmatter/index.js";

/** One problem as a string, so the same path, the same `unknown` and the same message compare equal. */
function identify(problem: FormatProblem): string {
	return JSON.stringify(problem.rule === "invalid-field" ? [problem.path, problem.unknown, problem.message] : [problem.message]);
}

/**
 * Finds what is wrong with a component's frontmatter whatever its role is, for a file whose `role`
 * is missing or wrong. It checks the raw mapping once with each of the `project`, `subcomponent` and
 * `queue` schemas, with `role` set to that schema's own role, and keeps the problems found all three
 * times (the same path, the same `unknown` and the same message), in the order the first check gives
 * them. Each such problem stays true for every role the person can choose, so none is false; a
 * problem that only some roles raise (`consumes`, a `poll` channel) is left out. Pure.
 */
export default function findCommonProblems({ raw }: { raw: Record<string, unknown> }): FormatProblem[] {
	const [first, ...rest] = [project, subcomponent, queue].map((schema) => {
		const checked = checkFrontmatter({ schema, frontmatter: { ...raw, role: schema.shape.role.value } });
		return checked.kind === "invalid" ? checked.problems : [];
	});
	const inRest = rest.map((problems) => new Set(problems.map(identify)));
	return first.filter((problem) => inRest.every((found) => found.has(identify(problem))));
}
