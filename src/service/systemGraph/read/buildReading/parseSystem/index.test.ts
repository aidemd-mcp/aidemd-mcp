import { describe, expect, it } from "vitest";
import { system as systemSchema } from "@/schemas/systemGraph/index.js";
import type { SourceFile } from "@/types/systemGraph/read/index.js";
import parseSystem from "./index.js";

const file = ".aide/system.aide";
const FRONTMATTER = [
	"---",
	"scope: Everything in the suite",
	"approval: approved",
	"key: aidemd-suite",
	"name: aidemd-suite",
	"description: The AIDE suite",
	"intent: Keep specs honest",
	"---",
].join("\n");
const STRATEGY = "\n## Strategy\n\n- aidemd-mcp calls aidemd-supervisor/bridge\n- bridge answers aidemd-mcp\n";

function makeSource(text: string): SourceFile {
	return { path: file, text };
}

describe("parseSystem", () => {
	it("reads the suite shape with no issues and each bullet as one sequence", () => {
		const { system, issues } = parseSystem({ source: makeSource(FRONTMATTER + STRATEGY) });

		expect(issues).toEqual([]);
		expect(system).toMatchObject({ key: "aidemd-suite", name: "aidemd-suite" });
		expect(system).not.toHaveProperty("broken");
		expect(system.strategy).toEqual(["aidemd-mcp calls aidemd-supervisor/bridge", "bridge answers aidemd-mcp"]);
	});

	it("returns the frontmatter fields exactly as the schema parses them, plus the strategy", () => {
		const { system } = parseSystem({ source: makeSource(FRONTMATTER + STRATEGY) });
		const { strategy, ...fields } = system;

		expect(fields).toEqual({
			scope: "Everything in the suite",
			approval: "approved",
			key: "aidemd-suite",
			name: "aidemd-suite",
			description: "The AIDE suite",
			intent: "Keep specs honest",
		});
		expect(systemSchema.safeParse(fields).success).toBe(true);
	});

	it("reports a missing name as invalid-field and still reads the sequences", () => {
		const { system, issues } = parseSystem({ source: makeSource(FRONTMATTER.replace("name: aidemd-suite\n", "") + STRATEGY) });

		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({ kind: "broken-rule", rule: "invalid-field", file, field: "name" });
		expect(issues[0]).not.toHaveProperty("component");
		expect(system).toEqual({
			broken: true,
			strategy: ["aidemd-mcp calls aidemd-supervisor/bridge", "bridge answers aidemd-mcp"],
		});
	});

	it("names a missing field in the message", () => {
		const { issues } = parseSystem({ source: makeSource(FRONTMATTER.replace("key: aidemd-suite\n", "") + STRATEGY) });

		expect(issues).toEqual([{ kind: "broken-rule", rule: "invalid-field", file, field: "key", message: "`key` is missing." }]);
	});

	it("reports an unknown field", () => {
		const { issues } = parseSystem({ source: makeSource(FRONTMATTER.replace("\n---", "\noutcomes: x\n---") + STRATEGY) });

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "invalid-field",
				file,
				field: "outcomes",
				message: "`outcomes` is not a field of the format.",
			},
		]);
	});

	it.each([
		["no Strategy", "\n", "The system file has no ## Strategy section."],
		["an empty Strategy", "\n## Strategy\n\n", "The system file's ## Strategy holds no interaction sequences."],
	])("gives missing-strategy for %s", (_name, body, message) => {
		const { issues } = parseSystem({ source: makeSource(FRONTMATTER + body) });

		expect(issues).toEqual([{ kind: "broken-rule", rule: "missing-strategy", file, message }]);
	});

	it.each([
		[
			"a ## References section",
			STRATEGY + "\n## References\n\nx\n",
			"The system file's body is a ## Strategy and nothing else; it also holds ## References.",
		],
		[
			"text before Strategy",
			"\nintro text\n" + STRATEGY,
			"The system file's body is a ## Strategy and nothing else; it holds text before ## Strategy.",
		],
	])("gives extra-section for %s", (_name, body, message) => {
		const { issues } = parseSystem({ source: makeSource(FRONTMATTER + body) });

		expect(issues).toEqual([{ kind: "broken-rule", rule: "extra-section", file, message }]);
	});

	it("reports the frontmatter issues before the body issues", () => {
		const { issues } = parseSystem({ source: makeSource(FRONTMATTER.replace("name: aidemd-suite\n", "") + "\n") });

		expect(issues.map((issue) => issue.rule)).toEqual(["invalid-field", "missing-strategy"]);
	});

	it("gives one invalid-yaml issue and nothing about the body for bad YAML", () => {
		const { system, issues } = parseSystem({ source: makeSource("---\nname: [unclosed\n---\n\n## Notes\n\nx\n") });

		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({ kind: "broken-rule", rule: "invalid-yaml", file });
		expect(issues[0].message).toMatch(/^The frontmatter is not valid YAML: /);
		expect(system).toEqual({ broken: true, strategy: [] });
	});

	it("gives the not-a-mapping message as given for a list frontmatter", () => {
		const { issues } = parseSystem({ source: makeSource("---\n- a\n- b\n---\n") });

		expect(issues).toEqual([
			{ kind: "broken-rule", rule: "invalid-yaml", file, message: "The frontmatter is not a mapping of fields." },
		]);
	});

	it("gives one no-frontmatter issue and nothing about the body for a file with no block", () => {
		const { system, issues } = parseSystem({ source: makeSource("## Strategy\n- a\n") });

		expect(issues).toEqual([
			{ kind: "broken-rule", rule: "no-frontmatter", file, message: "The file has no frontmatter block between --- lines." },
		]);
		expect(system).toEqual({ broken: true, strategy: [] });
	});

	it("gives one unreadable-file issue naming the code for an unreadable file", () => {
		const { system, issues } = parseSystem({ source: { path: file, unreadable: "EISDIR" } });

		expect(issues).toEqual([
			{ kind: "broken-rule", rule: "unreadable-file", file, message: "The file could not be read (EISDIR)." },
		]);
		expect(system).toEqual({ broken: true, strategy: [] });
	});

	it("does not change the source it is given", () => {
		const source = makeSource(FRONTMATTER + STRATEGY);
		const before = structuredClone(source);

		parseSystem({ source });

		expect(source).toEqual(before);
	});
});
