import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { beforeAll, describe, expect, it } from "vitest";

/*
 * Vitest strips types and CI never type-checks test files, so `@ts-expect-error` and `expectTypeOf`
 * prove nothing here. Instead each case below is a small source text compiled by the TypeScript
 * compiler itself, against the real `./index.js` and `../index.js` read from disk. Nothing is written:
 * the texts live in memory, under paths in this folder.
 */

const here = dirname(fileURLToPath(import.meta.url)).replace(/\\/g, "/");
const root = join(here, "../../../..").replace(/\\/g, "/");
const realSource = readFileSync(join(here, "index.ts"), "utf8");

/** What every case starts with: the names it may use and two helpers that fail to compile when a claim about types is false. */
const header = `
import type { Reading, ReadFile, Graph, SystemIntent, BrokenSystem, BrokenNode, Issue, SourceFile, MisplacedFile, UnreadableFolder, FormatProblem, ParsedDocument, KnownLists, ParsedComponent } from "./index.js";
import type { ComponentNode, Edge, Node, System, SurfacePort, ChannelPort, PublishesPort } from "../index.js";
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
declare function expectTrue<T extends true>(): void;
declare const wholeNode: ComponentNode;
declare const wholeSystem: SystemIntent;
declare const someNode: Graph["nodes"][number];
declare const someSystem: Graph["system"];
export {};
`;

/** The rules whose issue may name its component or leave it out; every other rule carries exactly the fields its example shows. */
const fileRules = ["unreadable-file", "no-frontmatter", "invalid-yaml", "invalid-field"];

/** One broken rule, written with the file and message every issue has. */
const issueBase = `kind: "broken-rule", file: "a/component.aide", message: "m"`;

/** Sources that must compile with no error at all, by what each one shows. */
const compiling: Record<string, string> = {
	"every exported name imports": `
		export type Names = [Reading, ReadFile, Graph, SystemIntent, BrokenSystem, BrokenNode, Issue, SourceFile, MisplacedFile, UnreadableFolder, FormatProblem, ParsedDocument<string>, KnownLists, ParsedComponent];`,
	"one issue of each shape": `
		export const issues: Issue[] = [
			{ ${issueBase}, rule: "missing-strategy" },
			{ ${issueBase}, rule: "invalid-field", field: "name" },
			{ ${issueBase}, rule: "invalid-field", component: "a", field: "name" },
			{ ${issueBase}, rule: "no-frontmatter" },
			{ ${issueBase}, rule: "invalid-folder-key", component: "a" },
			{ ${issueBase}, rule: "reference-to-missing-item", component: "a", field: "consumes", reference: "b#provides/x" },
			{ ${issueBase}, rule: "reference-to-own-item", component: "a", field: "enqueues", reference: "a#provides/x" },
			{ ${issueBase}, rule: "reference-to-wrong-type", component: "a", field: "deadLettersFrom", item: "a#provides/x", reference: "b#provides/y" },
			{ ${issueBase}, rule: "dead-letters-from-itself", component: "a", item: "a#provides/x" },
			{ ${issueBase}, rule: "dead-lettered-twice", component: "a", item: "a#provides/x", reference: "b#provides/y" },
			{ kind: "suspect", rule: "channel-never-enqueued", file: "a/component.aide", message: "m", component: "a", item: "a#provides/x" },
		];`,
	"a graph holds a whole node and a broken one, with a whole system": `
		export const graph: Graph = { system: wholeSystem, nodes: [wholeNode, { keyPath: "a", broken: true }], ports: [], edges: [] };
		export const reading: Reading = { graph, issues: [], files: [] };`,
	"a graph holds a broken system": `
		export const graph: Graph = { system: { broken: true, strategy: [] }, nodes: [], ports: [], edges: [] };`,
	"the mark separates a broken node from a whole one": `
		if ("broken" in someNode) {
			expectTrue<Equal<typeof someNode, BrokenNode>>();
		} else {
			expectTrue<Equal<typeof someNode, ComponentNode>>();
		}`,
	"the mark separates a broken system from a whole one": `
		if ("broken" in someSystem) {
			expectTrue<Equal<typeof someSystem, BrokenSystem>>();
		} else {
			expectTrue<Equal<typeof someSystem, SystemIntent>>();
		}`,
	"what is whole in the graph is exactly its public type": `
		expectTrue<Equal<Exclude<Graph["nodes"][number], BrokenNode>, ComponentNode>>();
		expectTrue<Equal<Graph["ports"][number], SurfacePort | ChannelPort | PublishesPort>>();
		expectTrue<Equal<Graph["edges"][number], Edge>>();
		expectTrue<Equal<Exclude<Graph["system"], BrokenSystem>, System & { strategy: string[] }>>();
		expectTrue<Equal<ParsedComponent["node"], Graph["nodes"][number]>>();`,
	"a broken node is a node with the mark": `
		expectTrue<BrokenNode extends Node & { broken: true } ? true : false>();`,
	"a result holds a graph and a flat list of issues": `
		export const reading: Reading = { graph: { system: wholeSystem, nodes: [], ports: [], edges: [] }, issues: [], files: [] };`,
	"a result holds the files it read, each with its key path or none": `
		export const system: ReadFile = { path: ".aide/system.aide", text: "t", keyPath: null };
		export const component: ReadFile = { path: "component/a/component.aide", unreadable: "EACCES", keyPath: "a" };
		export const reading: Reading = { graph: { system: wholeSystem, nodes: [], ports: [], edges: [] }, issues: [], files: [system, component] };`,
	"a file issue may name its component or leave it out": `
		export const issues: Issue[] = [${fileRules.map((rule) => `{ ${issueBase}, rule: "${rule}"${rule === "invalid-field" ? ', field: "name"' : ""} }, { ${issueBase}, rule: "${rule}", component: "a"${rule === "invalid-field" ? ', field: "name"' : ""} }`).join(",")}];`,
	"every rule has one kind, a file and a message, and the rules are not plain strings": `
		type Rules = Issue["rule"];
		type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never;
		type HasOneKind<Rule extends Rules> = [Extract<Issue, { rule: Rule }>["kind"]] extends [never]
			? false
			: IsUnion<Extract<Issue, { rule: Rule }>["kind"]> extends false ? true : false;
		type HasFileAndMessage<Rule extends Rules> = Equal<Extract<Issue, { rule: Rule }>["file"], string> extends true
			? Equal<Extract<Issue, { rule: Rule }>["message"], string>
			: false;
		expectTrue<Equal<{ [Rule in Rules]: HasOneKind<Rule> }[Rules], true>>();
		expectTrue<Equal<{ [Rule in Rules]: HasFileAndMessage<Rule> }[Rules], true>>();
		expectTrue<Equal<string extends Rules ? true : false, false>>();`,
};

/** Sources that must not compile: each gives an error of the one code named, and no other, with a reason. */
const refused: [name: string, code: number, source: string][] = [
	["an unlisted rule", 2322, `export const issue: Issue = { ${issueBase}, rule: "made-up" };`],
	["a suspect rule called a broken rule", 2322, `export const issue: Issue = { ${issueBase}, rule: "channel-never-enqueued", component: "a", item: "a#provides/x" };`],
	["a broken rule called a suspect item", 2322, `export const issue: Issue = { kind: "suspect", rule: "missing-strategy", file: "f", message: "m" };`],
	["an issue without its file", 2322, `export const issue: Issue = { kind: "broken-rule", rule: "missing-strategy", message: "m" };`],
	["an issue without its item", 2322, `export const issue: Issue = { ${issueBase}, rule: "dead-letters-from-itself", component: "a" };`],
	["a deadLettersFrom issue without its item", 2322, `export const issue: Issue = { ${issueBase}, rule: "reference-to-missing-item", component: "a", field: "deadLettersFrom", reference: "b#provides/y" };`],
	["an issue with a field its rule does not have", 2353, `export const issue: Issue = { ${issueBase}, rule: "missing-strategy", component: "a" };`],
	["a node with only some of its fields and no mark", 2322, `export const node: ComponentNode | BrokenNode = { keyPath: "a", name: "n" };`],
	["a broken mark that is false", 2322, `export const node: BrokenNode = { keyPath: "a", broken: false };`],
	["a broken node with a name", 2322, `export const node: BrokenNode = { keyPath: "a", broken: true, name: "n" };`],
	["a broken node that carries issues", 2353, `export const node: BrokenNode = { keyPath: "a", broken: true, issues: [] };`],
	["a broken node with a name, inside a graph", 2353, `export const graph: Graph = { system: wholeSystem, nodes: [{ keyPath: "a", broken: true, name: "n" }], ports: [], edges: [] };`],
	["a whole component also marked broken, inside a graph", 2322, `export const graph: Graph = { system: wholeSystem, nodes: [{ ...wholeNode, broken: true }], ports: [], edges: [] };`],
	["a broken system with a key, inside a graph", 2353, `export const graph: Graph = { system: { broken: true, strategy: [], key: "k" }, nodes: [], ports: [], edges: [] };`],
	["a whole system also marked broken, inside a graph", 2353, `export const graph: Graph = { system: { ...wholeSystem, broken: true }, nodes: [], ports: [], edges: [] };`],
	["a broken system whose mark is false", 2322, `export const graph: Graph = { system: { broken: false, strategy: [] }, nodes: [], ports: [], edges: [] };`],
	["a broken system without its sequences", 2322, `export const graph: Graph = { system: { broken: true }, nodes: [], ports: [], edges: [] };`],
	["a result without its issues", 2741, `export const reading: Reading = { graph: { system: wholeSystem, nodes: [], ports: [], edges: [] }, files: [] };`],
	["a result without its graph", 2741, `export const reading: Reading = { issues: [], files: [] };`],
	["a result without its files", 2741, `export const reading: Reading = { graph: { system: wholeSystem, nodes: [], ports: [], edges: [] }, issues: [] };`],
	["a file without its key path", 2322, `export const file: ReadFile = { path: ".aide/system.aide", text: "t" };`],
	["a file with a key path that is not one", 2322, `export const file: ReadFile = { path: "a", text: "t", keyPath: 3 };`],
	["a file with neither text nor an error", 2322, `export const file: ReadFile = { path: "a", keyPath: null };`],
];

/** Everything an issue carries but the rule's own fields: what each example below starts from. */
const common = { file: "a/component.aide", message: "m" };
type Example = Record<string, string>;
const broken = (rule: string, own: Example = {}): Example => ({ kind: "broken-rule", rule, ...common, ...own });
const suspect = (rule: string, own: Example): Example => ({ kind: "suspect", rule, ...common, ...own });
const aboutComponent = { component: "a" };
const aboutItem = { component: "a", item: "a#provides/x" };
const aboutRelation = { component: "a", field: "consumes", reference: "b#provides/y" };
const aboutDeadLetters = { component: "a", field: "deadLettersFrom", item: "a#provides/x", reference: "b#provides/y" };

/**
 * One issue with exactly the fields its rule requires, for every rule. A rule added to `Issue` needs
 * one entry here (the test "has an example for every rule" says which); each entry is then tried with
 * every field left out, the other kind, and a `field` that is not a relation.
 */
const examples: Example[] = [
	broken("unreadable-file"),
	broken("unreadable-folder"),
	broken("no-frontmatter"),
	broken("invalid-yaml"),
	broken("invalid-field", { field: "name" }),
	broken("component-body", aboutComponent),
	broken("missing-strategy"),
	broken("extra-section"),
	broken("misplaced-file"),
	broken("invalid-folder-key", aboutComponent),
	broken("missing-component-file", aboutComponent),
	broken("nested-project", aboutComponent),
	broken("outside-project", aboutComponent),
	broken("under-queue", aboutComponent),
	broken("reference-to-missing-component", aboutRelation),
	broken("reference-to-missing-component", aboutDeadLetters),
	broken("reference-to-missing-item", aboutRelation),
	broken("reference-to-missing-item", aboutDeadLetters),
	broken("reference-to-wrong-type", aboutRelation),
	broken("reference-to-wrong-type", aboutDeadLetters),
	broken("reference-to-own-item", aboutRelation),
	broken("dead-letters-from-itself", aboutItem),
	broken("dead-lettered-twice", { ...aboutItem, reference: "b#provides/y" }),
	broken("dead-letter-loop", { ...aboutItem, reference: "b#provides/y" }),
	suspect("channel-never-enqueued", aboutItem),
	suspect("channel-never-dequeued", aboutItem),
	suspect("package-never-installed", aboutItem),
];

/** The name a case goes by: the rule, and the shape when a rule has two. */
const label = (example: Example) => (example.field === "deadLettersFrom" ? `${example.rule} (deadLettersFrom)` : example.rule);
const asIssue = (example: Example) => `export const issue: Issue = ${JSON.stringify(example)};`;

/** Per example: it compiles whole, and does not once a field is left out, the kind is the other, or `field` is not a relation. */
const exampleCompiling: Record<string, string> = {};
const EXTRA = 2353;
const exampleRefused: [name: string, code: number, source: string][] = [];
for (const example of examples) {
	exampleCompiling[`${label(example)}: its example is a valid issue`] = asIssue(example);
	for (const key of Object.keys(example)) {
		const without = Object.fromEntries(Object.entries(example).filter(([left]) => left !== key));
		exampleRefused.push([`${label(example)}: without ${key}`, 2322, asIssue(without)]);
	}
	exampleRefused.push([`${label(example)}: with the other kind`, 2322, asIssue({ ...example, kind: example.kind === "suspect" ? "broken-rule" : "suspect" })]);
	if (example.field !== undefined && example.rule !== "invalid-field") {
		exampleRefused.push([`${label(example)}: with a field that is not a relation`, 2322, asIssue({ ...example, field: "made-up" })]);
	}
	for (const extra of ["component", "item", "field", "reference"]) {
		const allowed = extra === "component" && fileRules.includes(example.rule);
		if (example[extra] === undefined && !allowed) {
			exampleRefused.push([`${label(example)}: with a ${extra} it does not carry`, EXTRA, asIssue({ ...example, [extra]: extra === "field" ? "consumes" : "a#provides/x" })]);
		}
	}
	const hasDeadLetterShape = examples.some((other) => other.rule === example.rule && other.field === "deadLettersFrom");
	if (example.field !== undefined && example.field !== "deadLettersFrom" && example.rule !== "invalid-field" && !hasDeadLetterShape) {
		exampleRefused.push([`${label(example)}: with deadLettersFrom and an item`, 2322, asIssue({ ...example, field: "deadLettersFrom", item: "a#provides/x" })]);
	}
	if (example.field !== undefined && example.field !== "deadLettersFrom" && example.rule !== "invalid-field") {
		exampleRefused.push([`${label(example)}: deadLettersFrom without its item`, 2322, asIssue({ ...example, field: "deadLettersFrom" })]);
	}
}

const allCompiling: Record<string, string> = { ...compiling, ...exampleCompiling };
const allRefused = [...refused, ...exampleRefused];

describe("system specification graph reading types", () => {
	/** The error codes each case's source gave, by the case's name. */
	const codes = new Map<string, number[]>();
	/** Every rule `Issue` lists, as the compiler reads them. */
	const rules: string[] = [];

	beforeAll(() => {
		const config = ts.readConfigFile(`${root}/tsconfig.json`, ts.sys.readFile);
		const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
		const options: ts.CompilerOptions = { ...parsed.options, noEmit: true, declaration: false, types: [] };

		const names = [...Object.keys(allCompiling), ...allRefused.map(([name]) => name)];
		const sources = new Map<string, string>();
		names.forEach((name, index) => {
			const body = allCompiling[name] ?? allRefused.find(([refusedName]) => refusedName === name)![2];
			sources.set(`${here}/case-${index}.ts`, `${header}\n${body}`);
		});

		const host = ts.createCompilerHost(options, true);
		const { fileExists, readFile, getSourceFile } = host;
		host.fileExists = (file) => sources.has(file) || fileExists(file);
		host.readFile = (file) => sources.get(file) ?? readFile(file);
		host.getSourceFile = (file, languageVersion, ...rest) => {
			const text = sources.get(file);
			return text === undefined ? getSourceFile(file, languageVersion, ...rest) : ts.createSourceFile(file, text, languageVersion, true, ts.ScriptKind.TS);
		};

		sources.set(`${here}/rules.ts`, `${header}\nexport type Rules = Issue["rule"];`);
		const program = ts.createProgram([...sources.keys()], options, host);
		const rulesFile = program.getSourceFile(`${here}/rules.ts`)!;
		const checker = program.getTypeChecker();
		const alias = rulesFile.statements.filter(ts.isTypeAliasDeclaration).find((statement) => statement.name.text === "Rules")!;
		const union = checker.getTypeFromTypeNode(alias.type);
		rules.push(...(union.isUnion() ? union.types : [union]).map((type) => (type as ts.StringLiteralType).value));
		names.forEach((name, index) => {
			const file = program.getSourceFile(`${here}/case-${index}.ts`)!;
			const diagnostics = [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)];
			codes.set(name, diagnostics.map((diagnostic) => diagnostic.code));
		});
	}, 60_000);

	it.each(Object.keys(allCompiling))("compiles: %s", (name) => {
		expect(codes.get(name)).toEqual([]);
	});

	it.each(allRefused)("does not compile: %s", (name, code) => {
		const given = codes.get(name)!;
		expect(given.length, "the source gave an error").toBeGreaterThan(0);
		expect(new Set(given), `the source gave only error ${code}`).toEqual(new Set([code]));
	});

	it("has an example for every rule, and only for rules", () => {
		const exampled = new Set(examples.map((example) => example.rule));
		expect(rules.filter((rule) => !exampled.has(rule)), "rules with no example").toEqual([]);
		expect([...exampled].filter((rule) => !rules.includes(rule)), "examples of no rule").toEqual([]);
	});

	/** What the compiler says is wrong with the file's statements: each must be the one `import type` or a type alias. */
	function problemsWith(source: string): string[] {
		const file = ts.createSourceFile("index.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
		const imports = file.statements.filter(ts.isImportDeclaration);
		const problems = file.statements
			.filter((statement) => !ts.isImportDeclaration(statement) && !ts.isTypeAliasDeclaration(statement))
			.map((statement) => statement.getText(file).split("\n")[0]);
		if (imports.length !== 1) problems.push(`${imports.length} imports, not one`);
		for (const declaration of imports) {
			if (!declaration.importClause?.isTypeOnly) problems.push(`not a type import: ${declaration.getText(file)}`);
		}
		return problems;
	}

	it("holds only the one import type and type aliases", () => {
		expect(problemsWith(realSource)).toEqual([]);
	});

	it.each([
		["a value is declared", `${realSource}\nexport const rules = ["a"];\n`],
		["a schema is imported as a value", `${realSource}\nimport * as z from "zod";\n`],
		["a second import is added", `${realSource}\nimport type { Key } from "../index.js";\n`],
		["the import is not type-only", realSource.replace("import type {", "import {")],
		["an interface is declared", `${realSource}\nexport interface Extra { a: string }\n`],
	])("fails when %s", (_label, source) => {
		expect(problemsWith(source)).not.toEqual([]);
	});
});
