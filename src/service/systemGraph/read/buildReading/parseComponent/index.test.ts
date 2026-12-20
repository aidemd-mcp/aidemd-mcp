import { describe, expect, it } from "vitest";
import { componentNode } from "@/schemas/systemGraph/index.js";
import type { SourceFile } from "@/types/systemGraph/read/index.js";
import parseComponent from "./index.js";

const file = "component/aidemd-mcp/component.aide";

const SURFACE = [
	"  - key: tools",
	"    type: surface",
	"    kind: [mcp]",
	"    description: The AIDE tools.",
	"    auth: [none]",
];

const CHANNEL = [
	"  - key: jobs",
	"    type: channel",
	"    kind: [poll]",
	"    description: Jobs to do.",
	"    auth: [none]",
	"    schema: https://example.com/jobs.json",
];

/** A project's frontmatter lines, with the fields a test changes passed in as replacements. */
function project(extra: string[] = [], source = "git@github.com:aidemd-mcp/aidemd-mcp.git"): string[] {
	return [
		"name: The MCP server",
		"role: project",
		`source: "${source}"`,
		"description: The MCP server.",
		"consumes: []",
		"provides:",
		...SURFACE,
		...extra,
	];
}

function makeSource(lines: string[], { path = file, body = "" }: { path?: string; body?: string } = {}): SourceFile {
	return { path, text: `---\n${lines.join("\n")}\n---\n${body}` };
}

describe("parseComponent", () => {
	it("reads a project with no issues, as a node of its key path and every field", () => {
		const { node, knownLists, issues } = parseComponent({ source: makeSource(project()) });

		expect(issues).toEqual([]);
		expect(knownLists).toBeNull();
		expect(node).toMatchObject({ keyPath: "aidemd-mcp", role: "project", name: "The MCP server" });
		expect(node).not.toHaveProperty("broken");
		expect(componentNode.safeParse(node).success).toBe(true);
	});

	it("reads a subcomponent under its full key path", () => {
		const path = "component/aidemd-supervisor/component/bridge/component.aide";
		const { node, issues } = parseComponent({
			source: makeSource(project().map((line) => line.replace("role: project", "role: subcomponent")), { path }),
		});

		expect(issues).toEqual([]);
		expect(node).toMatchObject({ keyPath: "aidemd-supervisor/bridge", role: "subcomponent" });
		expect(componentNode.safeParse(node).success).toBe(true);
	});

	it("reads a queue with its channels", () => {
		const path = "component/audits/component/rabbitmq/component.aide";
		const lines = [
			"name: RabbitMQ",
			"role: queue",
			"source: git@github.com:owner/repo.git",
			"description: The broker.",
			"provides:",
			...CHANNEL,
		];
		const { node, issues } = parseComponent({ source: makeSource(lines, { path }) });

		expect(issues).toEqual([]);
		expect(node).toMatchObject({ keyPath: "audits/rabbitmq", role: "queue" });
		expect(componentNode.safeParse(node).success).toBe(true);
	});

	it("keeps consumes, enqueues, dequeues and installs on a project", () => {
		const { node, issues } = parseComponent({
			source: makeSource(
				project([
					"enqueues: [audits/rabbitmq#provides/jobs]",
					"dequeues: [audits/rabbitmq#provides/jobs]",
					"installs: [contracts#publishes/pkg]",
				]).map((line) => line.replace("consumes: []", "consumes: [audits/web#provides/site]")),
			),
		});

		expect(issues).toEqual([]);
		expect(node).toMatchObject({
			consumes: ["audits/web#provides/site"],
			enqueues: ["audits/rabbitmq#provides/jobs"],
			dequeues: ["audits/rabbitmq#provides/jobs"],
			installs: ["contracts#publishes/pkg"],
		});
	});

	it("breaks a queue that has consumes, naming the field as unknown", () => {
		const path = "component/audits/component/rabbitmq/component.aide";
		const lines = [
			"name: RabbitMQ",
			"role: queue",
			"source: git@github.com:owner/repo.git",
			"description: The broker.",
			"consumes: []",
			"provides:",
			...CHANNEL,
		];
		const { node, knownLists, issues } = parseComponent({ source: makeSource(lines, { path }) });

		expect(node).toEqual({ keyPath: "audits/rabbitmq", broken: true });
		expect(knownLists).toEqual({ enqueues: null, dequeues: null, installs: null });
		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "invalid-field",
				file: path,
				component: "audits/rabbitmq",
				field: "consumes",
				message: "`consumes` is not a field of the format.",
			},
		]);
	});

	it.each([
		["a local folder", "../sibling"],
		["a package name", "@scope/package"],
	])("breaks the node for %s as a source, and still knows every list", (_label, source) => {
		const { node, knownLists, issues } = parseComponent({ source: makeSource(project([], source)) });

		expect(node).toEqual({ keyPath: "aidemd-mcp", broken: true });
		expect(knownLists).toEqual({ enqueues: [], dequeues: [], installs: [] });
		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({
			kind: "broken-rule",
			rule: "invalid-field",
			file,
			component: "aidemd-mcp",
			field: "source",
		});
	});

	it("accepts a git@host:owner/repo source", () => {
		const { node, issues } = parseComponent({ source: makeSource(project([], "git@host:owner/repo")) });

		expect(issues).toEqual([]);
		expect(node).toMatchObject({ source: "git@host:owner/repo" });
	});

	it("names a nested field by its path joined with dots", () => {
		const lines = project().map((line) => line.replace("kind: [mcp]", "kind: [carrier-pigeon]"));
		const { issues } = parseComponent({ source: makeSource(lines) });

		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({ rule: "invalid-field", field: "provides.0.kind.0", component: "aidemd-mcp" });
	});

	it("reports an unknown nested field", () => {
		const lines = project().map((line) => (line === "    auth: [none]" ? "    auth: [none]\n    owner: me" : line));
		const { issues } = parseComponent({ source: makeSource(lines) });

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "invalid-field",
				file,
				component: "aidemd-mcp",
				field: "provides.0.owner",
				message: "`provides.0.owner` is not a field of the format.",
			},
		]);
	});

	it("reports one invalid-field issue per problem", () => {
		const lines = project(["owns: [x]", "color: red"]);
		const { issues } = parseComponent({ source: makeSource(lines) });

		expect(issues.map((issue) => ("field" in issue ? issue.field : null))).toEqual(["owns", "color"]);
	});

	it("reports a body and keeps the node as read", () => {
		const { node, knownLists, issues } = parseComponent({ source: makeSource(project(), { body: "\nSome prose.\n" }) });

		expect(node).toMatchObject({ keyPath: "aidemd-mcp", role: "project" });
		expect(knownLists).toBeNull();
		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "component-body",
				file,
				component: "aidemd-mcp",
				message: "A component file is frontmatter only; this one has a body.",
			},
		]);
	});

	it("reports a body after the problems when the frontmatter is also broken", () => {
		const { node, issues } = parseComponent({ source: makeSource(project(["owns: [x]"]), { body: "prose\n" }) });

		expect(node).toEqual({ keyPath: "aidemd-mcp", broken: true });
		expect(issues.map((issue) => issue.rule)).toEqual(["invalid-field", "component-body"]);
	});

	it("does not report a blank body", () => {
		const { issues } = parseComponent({ source: makeSource(project(), { body: "\n  \n\n" }) });

		expect(issues).toEqual([]);
	});

	it("gives one invalid-yaml issue and a node with no known list for bad YAML", () => {
		const { node, knownLists, issues } = parseComponent({ source: makeSource(["source: [unclosed"]) });

		expect(node).toEqual({ keyPath: "aidemd-mcp", broken: true });
		expect(knownLists).toEqual({ enqueues: null, dequeues: null, installs: null });
		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({ kind: "broken-rule", rule: "invalid-yaml", file, component: "aidemd-mcp" });
		expect(issues[0].message).toMatch(/^The frontmatter is not valid YAML: /);
	});

	it("gives one no-frontmatter issue for a file with no block", () => {
		const { node, knownLists, issues } = parseComponent({ source: { path: file, text: "just text\n" } });

		expect(node).toEqual({ keyPath: "aidemd-mcp", broken: true });
		expect(knownLists).toEqual({ enqueues: null, dequeues: null, installs: null });
		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "no-frontmatter",
				file,
				component: "aidemd-mcp",
				message: "The file has no frontmatter block between --- lines.",
			},
		]);
	});

	it("gives one unreadable-file issue naming the code for an unreadable file", () => {
		const path = "component/unreadable/component.aide";
		const { node, knownLists, issues } = parseComponent({ source: { path, unreadable: "EISDIR" } });

		expect(node).toEqual({ keyPath: "unreadable", broken: true });
		expect(knownLists).toEqual({ enqueues: null, dequeues: null, installs: null });
		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "unreadable-file",
				file: path,
				component: "unreadable",
				message: "The file could not be read (EISDIR).",
			},
		]);
	});

	it("keeps the key path as written and judges no folder name", () => {
		const path = "component/Bad/component.aide";
		const { node, issues } = parseComponent({ source: makeSource(project(), { path }) });

		expect(issues).toEqual([]);
		expect(node).toMatchObject({ keyPath: "Bad" });
	});

	it("does not change the source it is given", () => {
		const source = makeSource(project(), { body: "prose\n" });
		const before = structuredClone(source);

		parseComponent({ source });

		expect(source).toEqual(before);
	});
});

describe("parseComponent: a missing or wrong role", () => {
	const dropRole = (lines: string[]) => lines.filter((line) => line !== "role: project");
	const drop = (prefix: string) => (lines: string[]) => lines.filter((line) => !line.startsWith(prefix));
	const replace = (from: string, to: string) => (lines: string[]) => lines.map((line) => (line === from ? to : line));
	const fieldsOf = (lines: string[]) =>
		parseComponent({ source: makeSource(lines) }).issues.map((issue) => (issue.rule === "invalid-field" ? issue.field : issue.rule));

	it("reports a file with no role, no name and a bad source as three issues, the role first", () => {
		const lines = replace("name: The MCP server", "")(dropRole(project([], "nowhere"))).filter((line) => line !== "");
		const { node, knownLists, issues } = parseComponent({ source: makeSource(lines) });

		expect(node).toEqual({ keyPath: "aidemd-mcp", broken: true });
		expect(knownLists).toEqual({ enqueues: null, dequeues: null, installs: null });
		expect(issues.map((issue) => (issue.rule === "invalid-field" ? [issue.field, issue.message.slice(0, issue.field.length + 2)] : issue.rule))).toEqual([
			["role", "`role`"],
			["name", "`name`"],
			["source", "`source`"],
		]);
		expect(issues[0]).toMatchObject({ message: "`role` is missing." });
		expect(issues[1]).toMatchObject({ message: "`name` is missing." });
	});

	it("reports a file whose only fault is a missing role as one issue", () => {
		const { issues } = parseComponent({ source: makeSource(dropRole(project())) });

		expect(issues).toEqual([
			{ kind: "broken-rule", rule: "invalid-field", file, component: "aidemd-mcp", field: "role", message: "`role` is missing." },
		]);
	});

	it("reports a file that still says `type` where `role` belongs as role missing, then type unknown", () => {
		const lines = replace("role: project", "type: project")(project());
		const { node, issues } = parseComponent({ source: makeSource(lines) });

		expect(node).toEqual({ keyPath: "aidemd-mcp", broken: true });
		expect(issues).toEqual([
			{ kind: "broken-rule", rule: "invalid-field", file, component: "aidemd-mcp", field: "role", message: "`role` is missing." },
			{ kind: "broken-rule", rule: "invalid-field", file, component: "aidemd-mcp", field: "type", message: "`type` is not a field of the format." },
		]);
	});

	it("reports a wrong role, then what is wrong whatever the role is", () => {
		const lines = replace("role: project", "role: service")(project([], "nowhere"));

		expect(fieldsOf(lines)).toEqual(["role", "source"]);
		expect(parseComponent({ source: makeSource(lines) }).issues[0]).toMatchObject({
			message: "`role`: Invalid discriminator value. Expected 'project' | 'subcomponent' | 'queue'",
		});
	});

	it("does not report consumes, which a queue refuses, in a file with no role", () => {
		expect(fieldsOf(replace("consumes: []", "consumes: [other#provides/tools]")(dropRole(project())))).toEqual(["role"]);
	});

	it("does not report a poll channel, which a project refuses, in a file with no role", () => {
		const lines = dropRole(project()).filter((line) => !SURFACE.includes(line)).concat(CHANNEL);

		expect(fieldsOf(lines)).toEqual(["role"]);
	});

	it("does not report a missing consumes, which a queue refuses, in a file with no role", () => {
		expect(fieldsOf(drop("consumes")(dropRole(project())))).toEqual(["role"]);
	});

	it.each([
		["a bad source", (lines: string[]) => replace('source: "git@github.com:aidemd-mcp/aidemd-mcp.git"', 'source: "nowhere"')(lines)],
		["a missing name", drop("name:")],
		["a missing description", drop("description:")],
		["an unknown field", (lines: string[]) => [...lines, "colour: red"]],
		["a name of the wrong type", replace("name: The MCP server", "name: 7")],
		["a missing auth in a provides item", drop("    auth:")],
	])("still gives every issue it gave without a role when role is set to each value in turn: %s", (_label, mutate) => {
		const broken = mutate(project());
		const without = fieldsOf(dropRole(broken));
		expect(without[0]).toBe("role");
		const common = without.slice(1);
		expect(common.length).toBeGreaterThan(0);

		for (const role of ["project", "subcomponent", "queue"]) {
			const withRole = fieldsOf(broken.map((line) => (line === "role: project" ? `role: ${role}` : line)));
			expect(withRole).toEqual(expect.arrayContaining(common));
		}
	});

	it("names its field in every invalid-field message", () => {
		const lines = [...replace("role: project", "role: service")(project(["colour: red"], "nowhere")), "extra: 1"];
		const { issues } = parseComponent({ source: makeSource(lines) });

		expect(issues.length).toBeGreaterThan(2);
		for (const issue of issues) {
			if (issue.rule === "invalid-field") expect(issue.message).toContain(`\`${issue.field}\``);
		}
	});
});
