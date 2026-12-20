import { describe, expect, it } from "vitest";
import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, Issue } from "@/types/systemGraph/read/index.js";
import checkPlacement from "./index.js";

function makeNode(keyPath: string, role: "project" | "subcomponent" | "queue"): ComponentNode {
	const base = { keyPath, name: keyPath, source: "git@github.com:owner/repo.git", description: "A component." };
	if (role === "queue") {
		return {
			...base,
			role,
			provides: [
				{
					key: "jobs",
					type: "channel",
					kind: ["poll"],
					description: "Jobs.",
					auth: ["none"],
					schema: "https://example.com/jobs.json",
				},
			],
		};
	}
	return { ...base, role, consumes: [], provides: [] };
}

function makeBroken(keyPath: string): BrokenNode {
	return { keyPath, broken: true };
}

/** The rule and component of each issue, which every issue these checks give carries. */
function about(issues: Issue[]): [string, string | undefined][] {
	return issues.map((issue) => [issue.rule, "component" in issue ? issue.component : undefined]);
}

describe("checkPlacement", () => {
	it("reports a project below the top level", () => {
		const issues = checkPlacement({ nodes: [makeNode("a", "project"), makeNode("a/b", "project")] });

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "nested-project",
				file: "component/a/component/b/component.aide",
				component: "a/b",
				message: "a/b is a project, and projects sit only at the top level.",
			},
		]);
	});

	it.each(["subcomponent", "queue"] as const)("reports a %s at the top level", (role) => {
		const issues = checkPlacement({ nodes: [makeNode("a", role)] });

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "outside-project",
				file: "component/a/component.aide",
				component: "a",
				message: `a is a ${role}, and only projects sit at the top level.`,
			},
		]);
	});

	it("reports a component directly under a queue", () => {
		const issues = checkPlacement({ nodes: [makeNode("a", "project"), makeNode("a/q", "queue"), makeNode("a/q/x", "subcomponent")] });

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "under-queue",
				file: "component/a/component/q/component/x/component.aide",
				component: "a/q/x",
				message: "a/q/x sits under the queue a/q, and nothing sits under a queue.",
			},
		]);
	});

	it("does not report a component deeper under a queue again", () => {
		const issues = checkPlacement({
			nodes: [makeNode("a", "project"), makeNode("a/q", "queue"), makeNode("a/q/x", "subcomponent"), makeNode("a/q/x/y", "subcomponent")],
		});

		expect(about(issues).map(([, component]) => component)).toEqual(["a/q/x"]);
	});

	it("gives a project under a queue both issues", () => {
		const issues = checkPlacement({ nodes: [makeNode("a", "project"), makeNode("a/q", "queue"), makeNode("a/q/p", "project")] });

		expect(about(issues)).toEqual([
			["nested-project", "a/q/p"],
			["under-queue", "a/q/p"],
		]);
	});

	it("does not judge a child of a broken component on its parent's role", () => {
		const issues = checkPlacement({ nodes: [makeBroken("a"), makeNode("a/b", "subcomponent")] });

		expect(issues).toEqual([]);
	});

	it("does not judge a broken component on its own role", () => {
		expect(checkPlacement({ nodes: [makeBroken("a")] })).toEqual([]);
		expect(checkPlacement({ nodes: [makeNode("a", "project"), makeBroken("a/b")] })).toEqual([]);
	});

	it("still reports a broken child under a readable queue", () => {
		const issues = checkPlacement({ nodes: [makeNode("a", "project"), makeNode("a/q", "queue"), makeBroken("a/q/x")] });

		expect(about(issues)).toEqual([["under-queue", "a/q/x"]]);
	});

	it("reports a nested project under a broken parent, since its own role is what breaks the rule", () => {
		const issues = checkPlacement({ nodes: [makeBroken("a"), makeNode("a/p", "project")] });

		expect(about(issues)).toEqual([["nested-project", "a/p"]]);
	});

	it("accepts a subcomponent under a subcomponent, a queue under a subcomponent and a folder named component", () => {
		const issues = checkPlacement({
			nodes: [
				makeNode("a", "project"),
				makeNode("a/b", "subcomponent"),
				makeNode("a/b/c", "subcomponent"),
				makeNode("a/b/q", "queue"),
				makeNode("a/component", "subcomponent"),
			],
		});

		expect(issues).toEqual([]);
	});

	it("does not change its input", () => {
		const nodes = [makeNode("a", "project"), makeNode("a/p", "project")];
		const before = structuredClone(nodes);

		checkPlacement({ nodes });

		expect(nodes).toEqual(before);
	});
});
