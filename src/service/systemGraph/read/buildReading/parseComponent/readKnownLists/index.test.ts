import { describe, expect, it } from "vitest";
import { component } from "@/schemas/systemGraph/index.js";
import parseDocument from "../../shared/parseDocument/index.js";
import readKnownLists from "./index.js";

const path = "component/api/component.aide";

const BASE = [
	"name: Api",
	"type: project",
	"source: git@github.com:owner/repo.git",
	"description: The thing.",
	"consumes: []",
	"provides: []",
];

/** Reads frontmatter lines the way the reader does: parsed with the component schema, then its lists read. */
function read(lines: string[]) {
	const document = parseDocument({ source: { path, text: `---\n${lines.join("\n")}\n---\n` }, schema: component });
	return { document, lists: readKnownLists({ raw: document.raw, problems: document.problems }) };
}

describe("readKnownLists", () => {
	it("knows every list, absent ones as empty, when only source is wrong", () => {
		const { document, lists } = read([...BASE.filter((line) => !line.startsWith("source")), "source: ../sibling"]);

		expect(document.problems).toHaveLength(1);
		expect(lists).toEqual({ enqueues: [], dequeues: [], installs: [] });
	});

	it("returns the references a known list names", () => {
		const { lists } = read([
			...BASE.filter((line) => !line.startsWith("source")),
			"source: ../sibling",
			"enqueues: [queue#provides/jobs]",
			"dequeues: [queue#provides/jobs, queue#provides/dead]",
			"installs: [contracts#publishes/pkg]",
		]);

		expect(lists).toEqual({
			enqueues: ["queue#provides/jobs"],
			dequeues: ["queue#provides/jobs", "queue#provides/dead"],
			installs: ["contracts#publishes/pkg"],
		});
	});

	it("knows no list when a top-level field is misspelt", () => {
		const { lists } = read([...BASE, "enqueue: [queue#provides/jobs]"]);

		expect(lists).toEqual({ enqueues: null, dequeues: null, installs: null });
	});

	it("knows no list when type is wrong", () => {
		const { lists } = read([...BASE.filter((line) => !line.startsWith("type")), "type: service"]);

		expect(lists).toEqual({ enqueues: null, dequeues: null, installs: null });
	});

	it("knows no list when type is missing", () => {
		const { lists } = read(BASE.filter((line) => !line.startsWith("type")));

		expect(lists).toEqual({ enqueues: null, dequeues: null, installs: null });
	});

	it("does not know only the list that has a bad item", () => {
		const { document, lists } = read([...BASE, "enqueues: [queue#provides/jobs]", "dequeues: [not a reference]"]);

		expect(document.problems).toHaveLength(1);
		expect(lists).toEqual({ enqueues: ["queue#provides/jobs"], dequeues: null, installs: [] });
	});

	it("does not know a list that is not a list", () => {
		const { lists } = read([...BASE, "installs: nope"]);

		expect(lists).toEqual({ enqueues: [], dequeues: [], installs: null });
	});

	it("does not know a list with a repeated item", () => {
		const { lists } = read([...BASE, "enqueues: [queue#provides/jobs, queue#provides/jobs]"]);

		expect(lists).toEqual({ enqueues: null, dequeues: [], installs: [] });
	});

	it("is not held back by a problem inside another field", () => {
		const { lists } = read([...BASE.filter((line) => !line.startsWith("provides")), "provides: nope", "installs: [contracts#publishes/pkg]"]);

		expect(lists).toEqual({ enqueues: [], dequeues: [], installs: ["contracts#publishes/pkg"] });
	});

	it("knows no list when no mapping could be read", () => {
		expect(readKnownLists({ raw: null, problems: [] })).toEqual({ enqueues: null, dequeues: null, installs: null });
	});
});
