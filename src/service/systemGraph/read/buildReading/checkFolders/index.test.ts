import { describe, expect, it } from "vitest";
import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, Issue } from "@/types/systemGraph/read/index.js";
import checkFolders from "./index.js";

function makeNode(keyPath: string): ComponentNode {
	return {
		keyPath,
		type: "project",
		name: keyPath,
		source: "git@github.com:owner/repo.git",
		description: "A component.",
		consumes: [],
		provides: [],
	};
}

function makeBroken(keyPath: string): BrokenNode {
	return { keyPath, broken: true };
}

/** The rule and component of each issue, which every issue these checks give carries. */
function about(issues: Issue[]): [string, string | undefined][] {
	return issues.map((issue) => [issue.rule, "component" in issue ? issue.component : undefined]);
}

describe("checkFolders", () => {
	it("reports nothing for a chain of folders that all hold a component file", () => {
		expect(checkFolders({ nodes: [makeNode("a"), makeNode("a/b"), makeNode("a/b/c")] })).toEqual([]);
	});

	it("reports a folder name that is not a key, filed where its component file belongs", () => {
		const issues = checkFolders({ nodes: [makeNode("Bad_Name")] });

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "invalid-folder-key",
				file: "component/Bad_Name/component.aide",
				component: "Bad_Name",
				message:
					"Component folder Bad_Name must be a key: lowercase letters and digits, words joined by single hyphens, such as audit-website.",
			},
		]);
	});

	it("reports a bad folder name with two children once", () => {
		const issues = checkFolders({ nodes: [makeNode("Bad"), makeNode("Bad/one"), makeNode("Bad/two")] });

		expect(about(issues).map(([rule]) => rule)).toEqual(["invalid-folder-key"]);
	});

	it("reports a bad name under a good parent against the bad folder", () => {
		const issues = checkFolders({ nodes: [makeNode("a"), makeNode("a/Bad")] });

		expect(issues).toMatchObject([{ rule: "invalid-folder-key", component: "a/Bad", file: "component/a/component/Bad/component.aide" }]);
	});

	it("reports a folder on a component's path with no component file, where the file belongs", () => {
		const issues = checkFolders({ nodes: [makeNode("a/b")] });

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "missing-component-file",
				file: "component/a/component.aide",
				component: "a",
				message: "a is on another component's path but has no component.aide.",
			},
		]);
	});

	it("reports a missing folder with two children once", () => {
		const issues = checkFolders({ nodes: [makeNode("a/one"), makeNode("a/two")] });

		expect(about(issues)).toEqual([["missing-component-file", "a"]]);
	});

	it("reports every missing folder on a deep path", () => {
		const issues = checkFolders({ nodes: [makeNode("a/b/c")] });

		expect(about(issues).map(([, component]) => component)).toEqual(["a", "a/b"]);
	});

	it("reports each bad folder name of one key path against its own folder", () => {
		const issues = checkFolders({ nodes: [makeNode("A"), makeNode("A/B")] });

		expect(about(issues)).toEqual([
			["invalid-folder-key", "A"],
			["invalid-folder-key", "A/B"],
		]);
	});

	it("gives a folder that is both a bad key and missing one issue of each rule", () => {
		const issues = checkFolders({ nodes: [makeNode("Bad/child")] });

		expect(about(issues).map(([rule]) => rule)).toEqual(["invalid-folder-key", "missing-component-file"]);
	});

	it("counts a broken component as a component file that exists", () => {
		expect(checkFolders({ nodes: [makeBroken("a"), makeNode("a/b")] })).toEqual([]);
	});

	it("accepts a folder named component", () => {
		expect(checkFolders({ nodes: [makeNode("a"), makeNode("a/component")] })).toEqual([]);
	});

	it("does not change its input", () => {
		const nodes = [makeNode("a/b")];
		const before = structuredClone(nodes);

		checkFolders({ nodes });

		expect(nodes).toEqual(before);
	});
});
