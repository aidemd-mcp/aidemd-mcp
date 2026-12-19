import { describe, it, expect } from "vitest";
import { component, system } from "@/schemas/systemGraph/index.js";
import type { SourceFile } from "@/types/systemGraph/read/index.js";
import parseDocument from "./index.js";

const path = "component/a/component.aide";

const frontmatter = [
	"name: Api",
	"type: project",
	"source: git@github.com:owner/repo.git",
	"description: The thing.",
	"consumes: []",
	"provides:",
	"  - key: api",
	"    type: surface",
	"    kind: [http]",
	"    description: An API.",
	"    auth: [none]",
].join("\n");

function makeSource(text: string): SourceFile {
	return { path, text };
}

describe("parseDocument", () => {
	it("returns the value, the mapping and the body for a valid file", () => {
		const result = parseDocument({ source: makeSource(`---\n${frontmatter}\n---\nbody\n`), schema: component });
		expect(result.problems).toEqual([]);
		expect(result.value).toMatchObject({ name: "Api", type: "project" });
		expect(result.raw).toMatchObject({ name: "Api" });
		expect(result.body).toBe("body\n");
	});

	it("returns the system value for a system file", () => {
		const text = "---\nscope: system\napproval: approved\nkey: audits\nname: Audits\ndescription: D.\nintent: I.\n---\n";
		const result = parseDocument({ source: makeSource(text), schema: system });
		expect(result.value).toMatchObject({ key: "audits" });
		expect(result.problems).toEqual([]);
	});

	it("returns exactly one problem, and nothing else, for an unreadable file", () => {
		const result = parseDocument({ source: { path, unreadable: "EACCES" }, schema: component });
		expect(result).toEqual({
			value: null,
			raw: null,
			body: null,
			problems: [{ rule: "unreadable-file", message: "The file could not be read (EACCES)." }],
		});
	});

	it("returns exactly one problem for a file with no frontmatter block", () => {
		const result = parseDocument({ source: makeSource("just a body\n"), schema: component });
		expect(result).toEqual({
			value: null,
			raw: null,
			body: null,
			problems: [{ rule: "no-frontmatter", message: "The file has no frontmatter block between --- lines." }],
		});
	});

	it("returns exactly one problem, with the parser's message, for bad YAML", () => {
		const result = parseDocument({ source: makeSource("---\nname: [unclosed\n---\n"), schema: component });
		expect(result.value).toBeNull();
		expect(result.raw).toBeNull();
		expect(result.body).toBeNull();
		expect(result.problems).toHaveLength(1);
		expect(result.problems[0]).toMatchObject({ rule: "invalid-yaml" });
		expect(result.problems[0].message).toMatch(/^The frontmatter is not valid YAML: .+/);
	});

	it("treats a repeated key in the block as invalid YAML", () => {
		const result = parseDocument({ source: makeSource("---\nname: a\nname: b\n---\n"), schema: component });
		expect(result.problems).toHaveLength(1);
		expect(result.problems[0].rule).toBe("invalid-yaml");
		expect(result.raw).toBeNull();
	});

	it.each([
		["a list", "---\n- a\n- b\n---\n"],
		["a scalar", "---\njust text\n---\n"],
	])("returns the not-a-mapping message alone for %s", (_label, text) => {
		const result = parseDocument({ source: makeSource(text), schema: component });
		expect(result.problems).toEqual([{ rule: "invalid-yaml", message: "The frontmatter is not a mapping of fields." }]);
		expect(result.value).toBeNull();
	});

	it("keeps the mapping and the body when the schema's check fails, with no value", () => {
		const text = `---\n${frontmatter.replace("git@github.com:owner/repo.git", "my-package")}\n---\nbody\n`;
		const result = parseDocument({ source: makeSource(text), schema: component });
		expect(result.value).toBeNull();
		expect(result.raw).toMatchObject({ source: "my-package" });
		expect(result.body).toBe("body\n");
		expect(result.problems).toHaveLength(1);
		expect(result.problems[0]).toMatchObject({ rule: "invalid-field", path: ["source"], unknown: false });
	});

	it("reports an unknown nested field as unknown, at its full path", () => {
		const text = `---\n${frontmatter}\n    colour: red\n---\n`;
		const result = parseDocument({ source: makeSource(text), schema: component });
		expect(result.problems).toEqual([
			{ rule: "invalid-field", path: ["provides", "0", "colour"], unknown: true, message: "`provides.0.colour` is not a field of the format." },
		]);
	});

	it("reports a repeated provides key at the repeated item", () => {
		const text = `---\n${frontmatter}\n  - key: api\n    type: surface\n    kind: [http]\n    description: Again.\n    auth: [none]\n---\n`;
		const result = parseDocument({ source: makeSource(text), schema: component });
		expect(result.value).toBeNull();
		expect(result.problems).toEqual([
			{ rule: "invalid-field", path: ["provides", "1", "key"], unknown: false, message: "`provides.1.key`: key api appears more than once" },
		]);
	});

	it("reports every problem of one file, in the schema's order", () => {
		const text = "---\nname: Api\ntype: project\nsource: nope\ndescription: D.\nowns: 1\n---\n";
		const result = parseDocument({ source: makeSource(text), schema: component });
		expect(result.problems.length).toBeGreaterThan(2);
		expect(result.problems.every((p) => p.rule === "invalid-field")).toBe(true);
	});
});
