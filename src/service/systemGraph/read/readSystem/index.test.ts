import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import readSystem from "./index.js";

const state = vi.hoisted(() => ({ failWith: null as Error | null }));

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...actual,
		readFile: (...args: Parameters<typeof actual.readFile>) => {
			if (state.failWith) return Promise.reject(state.failWith);
			return actual.readFile(...args);
		},
	};
});

const FILE = ".aide/system.aide";
const FRONTMATTER = [
	"---",
	"scope: Everything in the suite",
	"approval: approved",
	"name: aidemd-suite",
	"description: The AIDE suite",
	"intent: Keep specs honest",
	"---",
].join("\n");
const STRATEGY = "\n## Strategy\n\n- aidemd-mcp calls aidemd-supervisor/bridge\n- bridge answers aidemd-mcp\n";

let root: string;

async function writeSystem(content: string): Promise<void> {
	await mkdir(join(root, ".aide"), { recursive: true });
	await writeFile(join(root, FILE), content);
}

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "read-system-"));
	state.failWith = null;
});

afterEach(async () => {
	state.failWith = null;
	await rm(root, { recursive: true, force: true });
});

describe("readSystem", () => {
	it("reads the suite shape with no faults and each bullet as one sequence", async () => {
		await writeSystem(FRONTMATTER + STRATEGY);

		const { system, faults } = await readSystem({ root });

		expect(faults).toEqual([]);
		expect(system?.file).toBe(FILE);
		expect(system?.document?.name).toBe("aidemd-suite");
		expect(system?.interactionSequences).toEqual([
			"aidemd-mcp calls aidemd-supervisor/bridge",
			"bridge answers aidemd-mcp",
		]);
	});

	it("reports a missing name as invalid-field and still reads the rest", async () => {
		await writeSystem(FRONTMATTER.replace("name: aidemd-suite\n", "") + STRATEGY);

		const { system, faults } = await readSystem({ root });

		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ file: FILE, rule: "invalid-field", field: "name" });
		expect(system?.document).toBeNull();
		expect(system?.interactionSequences).toHaveLength(2);
	});

	it("reports an unknown field", async () => {
		await writeSystem(FRONTMATTER.replace("\n---", "\noutcomes: x\n---") + STRATEGY);

		const { faults } = await readSystem({ root });

		expect(faults).toEqual([
			{ file: FILE, rule: "invalid-field", field: "outcomes", message: "Unknown field: the format has no outcomes." },
		]);
	});

	it.each([
		["no Strategy", "\n", "The system file has no ## Strategy section."],
		["an empty Strategy", "\n## Strategy\n\n", "The system file's ## Strategy holds no interaction sequences."],
	])("gives missing-strategy for %s", async (_name, body, message) => {
		await writeSystem(FRONTMATTER + body);

		const { faults } = await readSystem({ root });

		expect(faults).toEqual([{ file: FILE, rule: "missing-strategy", message }]);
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
	])("gives extra-section for %s", async (_name, body, message) => {
		await writeSystem(FRONTMATTER + body);

		const { faults } = await readSystem({ root });

		expect(faults).toEqual([{ file: FILE, rule: "extra-section", message }]);
	});

	it("gives one frontmatter-syntax fault and no body faults for bad YAML", async () => {
		await writeSystem("---\nname: [unclosed\n---\n\n## Notes\n\nx\n");

		const { system, faults } = await readSystem({ root });

		expect(faults).toHaveLength(1);
		expect(faults[0].rule).toBe("frontmatter-syntax");
		expect(faults[0].message).toMatch(/^The frontmatter is not valid YAML: /);
		expect(system).toEqual({ file: FILE, document: null, interactionSequences: [] });
	});

	it("gives the not-a-mapping message as given for a list frontmatter", async () => {
		await writeSystem("---\n- a\n- b\n---\n");

		const { faults } = await readSystem({ root });

		expect(faults).toEqual([
			{ file: FILE, rule: "frontmatter-syntax", message: "The frontmatter is not a mapping of fields." },
		]);
	});

	it("gives one no-frontmatter fault for a file with no block", async () => {
		await writeSystem("## Strategy\n- a\n");

		const { system, faults } = await readSystem({ root });

		expect(faults).toEqual([
			{ file: FILE, rule: "no-frontmatter", message: "The file has no frontmatter block between --- lines." },
		]);
		expect(system).toEqual({ file: FILE, document: null, interactionSequences: [] });
	});

	it("returns system null and one unreadable fault naming the code for an unreadable file", async () => {
		await mkdir(join(root, FILE), { recursive: true });

		const { system, faults } = await readSystem({ root });

		expect(system).toBeNull();
		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ file: FILE, rule: "unreadable" });
		expect(faults[0].message).toMatch(/^The file could not be read \([A-Z]+\)\.$/);
	});

	it("does not catch a rejection that is not a filesystem failure", async () => {
		const boom = new Error("boom");
		state.failWith = boom;

		await expect(readSystem({ root })).rejects.toBe(boom);
	});
});
