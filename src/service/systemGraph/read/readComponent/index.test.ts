import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import readComponent from "./index.js";

const file = "component/aidemd-mcp/component.aide";

const validFrontmatter = `source: git@github.com:aidemd-mcp/aidemd-mcp.git
description: The MCP server.
consumes: []
provides:
  - name: tools
    kind: mcp
    description: The AIDE tools.
    auth: [none]
`;

let root: string;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), "read-component-"));
});

afterAll(async () => {
	await rm(root, { recursive: true, force: true });
});

async function put(path: string, content: string) {
	await mkdir(join(root, path, ".."), { recursive: true });
	await writeFile(join(root, path), content);
}

describe("readComponent", () => {
	it("reads a valid page with no faults", async () => {
		await put(file, `---\n${validFrontmatter}---\n`);
		const { component, faults } = await readComponent({ root, file });
		expect(faults).toEqual([]);
		expect(component).toMatchObject({ path: "aidemd-mcp", parent: null, file });
		expect(component.page?.provides[0]?.name).toBe("tools");
	});

	it("reads a nested component under its full path", async () => {
		const nested = "component/aidemd-supervisor/component/bridge/component.aide";
		await put(nested, `---\n${validFrontmatter}---\n`);
		const { component } = await readComponent({ root, file: nested });
		expect(component).toMatchObject({ path: "aidemd-supervisor/bridge", parent: "aidemd-supervisor" });
	});

	it.each([
		["a local folder", "../sibling"],
		["a package name", "@scope/package"],
	])("faults %s as a source", async (_label, source) => {
		await put(file, `---\n${validFrontmatter.replace(/^source: .*$/m, `source: "${source}"`)}---\n`);
		const { component, faults } = await readComponent({ root, file });
		expect(component.page).toBeNull();
		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ file, rule: "invalid-field", field: "source", component: "aidemd-mcp" });
	});

	it("accepts a git@host:owner/repo source", async () => {
		await put(file, `---\n${validFrontmatter.replace(/^source: .*$/m, "source: git@host:owner/repo")}---\n`);
		const { component, faults } = await readComponent({ root, file });
		expect(faults).toEqual([]);
		expect(component.page?.source).toBe("git@host:owner/repo");
	});

	it("faults an unknown field", async () => {
		await put(file, `---\n${validFrontmatter}owns: [x]\n---\n`);
		const { component, faults } = await readComponent({ root, file });
		expect(component.page).toBeNull();
		expect(faults).toEqual([
			{
				file,
				rule: "invalid-field",
				field: "owns",
				component: "aidemd-mcp",
				message: "Unknown field: the format has no owns.",
			},
		]);
	});

	it("faults a body and still reads the page", async () => {
		await put(file, `---\n${validFrontmatter}---\n\nSome prose.\n`);
		const { component, faults } = await readComponent({ root, file });
		expect(component.page).not.toBeNull();
		expect(faults).toEqual([
			{
				file,
				rule: "component-body",
				component: "aidemd-mcp",
				message: "A component file is frontmatter only; this one has a body.",
			},
		]);
	});

	it("faults bad YAML with one fault and a null page", async () => {
		await put(file, "---\nsource: [unclosed\n---\n");
		const { component, faults } = await readComponent({ root, file });
		expect(component.page).toBeNull();
		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ file, rule: "frontmatter-syntax", component: "aidemd-mcp" });
		expect(faults[0]?.message).toMatch(/^The frontmatter is not valid YAML: /);
	});

	it("faults a file with no frontmatter", async () => {
		await put(file, "just text\n");
		const { component, faults } = await readComponent({ root, file });
		expect(component.page).toBeNull();
		expect(faults).toEqual([
			{
				file,
				rule: "no-frontmatter",
				component: "aidemd-mcp",
				message: "The file has no frontmatter block between --- lines.",
			},
		]);
	});

	it("faults an unreadable file with its code and a null page", async () => {
		const folderFile = "component/unreadable/component.aide";
		await mkdir(join(root, folderFile), { recursive: true });
		const { component, faults } = await readComponent({ root, file: folderFile });
		expect(component).toEqual({ path: "unreadable", parent: null, file: folderFile, page: null });
		expect(faults).toEqual([
			{
				file: folderFile,
				rule: "unreadable",
				component: "unreadable",
				message: "The file could not be read (EISDIR).",
			},
		]);
	});

	it("keeps a bad folder name's fault and the path as written", async () => {
		const bad = "component/Bad/component.aide";
		await put(bad, `---\n${validFrontmatter}---\n`);
		const { component, faults } = await readComponent({ root, file: bad });
		expect(component.path).toBe("Bad");
		expect(faults.map((fault) => fault.rule)).toEqual(["invalid-folder-name"]);
	});
});
