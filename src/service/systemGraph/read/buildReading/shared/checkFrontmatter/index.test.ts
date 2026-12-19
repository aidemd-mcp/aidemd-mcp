import { describe, it, expect } from "vitest";
import { component, system } from "@/schemas/systemGraph/index.js";
import type { FormatProblem } from "@/types/systemGraph/read/index.js";
import checkFrontmatter from "./index.js";

const page = {
	name: "Api",
	type: "project",
	source: "git@github.com:owner/repo.git",
	description: "The thing.",
	consumes: [],
	provides: [{ key: "api", type: "surface", kind: ["http"], description: "An API.", auth: ["none"] }],
};

const document = {
	key: "aidemd-suite",
	name: "AIDE suite",
	description: "The suite.",
	intent: "Document it.",
};

function problemsOf(result: ReturnType<typeof checkFrontmatter>): FormatProblem[] {
	if (result.kind !== "invalid") throw new Error("expected invalid");
	return result.problems;
}

describe("checkFrontmatter", () => {
	it("returns a value equal to the input on success", () => {
		expect(checkFrontmatter({ schema: component, frontmatter: page })).toEqual({ kind: "valid", value: page });
	});

	it("returns a system value on success", () => {
		expect(checkFrontmatter({ schema: system, frontmatter: document })).toEqual({ kind: "valid", value: document });
	});

	it("reports a missing field with its path", () => {
		const { description: _description, ...withoutDescription } = page;
		const problems = problemsOf(checkFrontmatter({ schema: component, frontmatter: withoutDescription }));
		expect(problems).toHaveLength(1);
		expect(problems[0]).toMatchObject({ rule: "invalid-field", path: ["description"], unknown: false, message: "`description` is missing." });
	});

	it("accepts a component with no source, whose repository does not exist yet", () => {
		const { source: _source, ...withoutSource } = page;
		expect(checkFrontmatter({ schema: component, frontmatter: withoutSource })).toEqual({ kind: "valid", value: withoutSource });
	});

	it("reports a missing field of a system file with its name", () => {
		const { key: _key, ...withoutKey } = document;
		const problems = problemsOf(checkFrontmatter({ schema: system, frontmatter: withoutKey }));

		expect(problems).toEqual([{ rule: "invalid-field", path: ["key"], unknown: false, message: "`key` is missing." }]);
	});

	it("reports a bad source with the field, then the schema's own message", () => {
		const bad = { ...page, source: "my-package" };
		const problems = problemsOf(checkFrontmatter({ schema: component, frontmatter: bad }));
		const issue = component.safeParse(bad).error?.issues[0];
		expect(problems).toEqual([{ rule: "invalid-field", path: ["source"], unknown: false, message: `\`source\`: ${issue?.message}` }]);
	});

	it("reports one problem per unknown top-level key, with the key at the end of the path", () => {
		const problems = problemsOf(checkFrontmatter({ schema: component, frontmatter: { ...page, owns: 1, extra: 2 } }));
		expect(problems).toHaveLength(2);
		expect(problems.map((p) => (p.rule === "invalid-field" ? p.path : null)).sort()).toEqual([["extra"], ["owns"]]);
		expect(problems.every((p) => p.rule === "invalid-field" && p.unknown)).toBe(true);
		expect(problems.map((p) => p.message).sort()).toEqual([
			"`extra` is not a field of the format.",
			"`owns` is not a field of the format.",
		]);
	});

	it("reports an unknown nested field with the path down to it", () => {
		const bad = { ...page, provides: [{ ...page.provides[0], colour: "red" }] };
		const problems = problemsOf(checkFrontmatter({ schema: component, frontmatter: bad }));
		expect(problems).toEqual([
			{ rule: "invalid-field", path: ["provides", "0", "colour"], unknown: true, message: "`provides.0.colour` is not a field of the format." },
		]);
	});

	it("reports a nested issue with its path as strings", () => {
		const bad = { ...page, provides: [{ ...page.provides[0], auth: [] }] };
		const problems = problemsOf(checkFrontmatter({ schema: component, frontmatter: bad }));
		expect(problems.some((p) => p.rule === "invalid-field" && p.path.join(".") === "provides.0.auth" && !p.unknown)).toBe(true);
	});

	it("reports a key repeated in a list at the repeated item", () => {
		const item = page.provides[0];
		const bad = { ...page, provides: [item, { ...item }] };
		const problems = problemsOf(checkFrontmatter({ schema: component, frontmatter: bad }));
		expect(problems).toEqual([
			{ rule: "invalid-field", path: ["provides", "1", "key"], unknown: false, message: "`provides.1.key`: key api appears more than once" },
		]);
	});

	it("gives a root-level issue an empty path", () => {
		const problems = problemsOf(checkFrontmatter({ schema: component, frontmatter: "text" }));
		expect(problems).toHaveLength(1);
		expect(problems[0]).toMatchObject({ rule: "invalid-field", path: [], unknown: false });
	});
});
