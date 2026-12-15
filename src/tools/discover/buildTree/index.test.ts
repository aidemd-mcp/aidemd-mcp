import { describe, it, expect } from "vitest";
import buildTree from "./index.js";
import type { AideFile, SpecApproval } from "@/types/index.js";

function makeAideFile(
	relativePath: string,
	type: AideFile["type"],
	summary = "",
	description = "",
	workStatus?: AideFile["workStatus"],
	approval?: SpecApproval,
): AideFile {
	return {
		path: `/project/${relativePath}`,
		relativePath,
		type,
		summary,
		description,
		...(workStatus ? { workStatus } : {}),
		...(approval ? { approval } : {}),
	};
}

describe("buildTree", () => {
	it("renders a single file at root", () => {
		const files = [makeAideFile(".aide", "intent", "", "Root spec for the project")];
		const tree = buildTree(files, "/project");

		expect(tree).toContain("./");
		expect(tree).toContain(".aide [intent]");
		expect(tree).toContain("Root spec for the project");
	});

	it("groups files by directory", () => {
		const files = [
			makeAideFile("src/.aide", "intent", "Source spec"),
			makeAideFile("src/lib/.aide", "intent", "Lib spec"),
		];
		const tree = buildTree(files, "/project");

		expect(tree).toContain("src/");
		expect(tree).toContain("src/lib/");
	});

	it("sorts files by type then name within a directory", () => {
		const files = [
			makeAideFile("src/research.aide", "research", "Research"),
			makeAideFile("src/intent.aide", "intent", "Intent"),
			makeAideFile("src/todo.aide", "todo", "Todo"),
		];
		const tree = buildTree(files, "/project");
		const lines = tree.split("\n");

		// intent should come before research, research before todo
		const intentIdx = lines.findIndex((l) => l.includes("[intent]"));
		const researchIdx = lines.findIndex((l) => l.includes("[research]"));
		const todoIdx = lines.findIndex((l) => l.includes("[todo]"));

		expect(intentIdx).toBeLessThan(researchIdx);
		expect(researchIdx).toBeLessThan(todoIdx);
	});

	it("uses tree-drawing characters", () => {
		const files = [
			makeAideFile("src/.aide", "intent", "First"),
			makeAideFile("src/research.aide", "research", "Second"),
		];
		const tree = buildTree(files, "/project");

		expect(tree).toContain("├──");
		expect(tree).toContain("└──");
	});

	it("returns empty string for no files", () => {
		expect(buildTree([], "/project")).toBe("");
	});

	it("includes description after dash separator for intent files", () => {
		const files = [makeAideFile("src/.aide", "intent", "", "Strategy and contracts")];
		const tree = buildTree(files, "/project");

		expect(tree).toContain("— Strategy and contracts");
	});

	it.each(["proposed", "approved", "completed"] as const)(
		"renders a plan with workStatus %s as [plan: %s]",
		(workStatus) => {
			const files = [makeAideFile("src/plan.aide", "plan", "3/5 done", "", workStatus)];
			const tree = buildTree(files, "/project");

			expect(tree).toContain(`plan.aide [plan: ${workStatus}] — 3/5 done`);
		},
	);

	it.each(["approved", "abandoned"] as const)(
		"renders a todo with workStatus %s as [todo: %s]",
		(workStatus) => {
			const files = [makeAideFile("src/todo.aide", "todo", "1/2 done", "", workStatus)];
			const tree = buildTree(files, "/project");

			expect(tree).toContain(`todo.aide [todo: ${workStatus}] — 1/2 done`);
		},
	);

	it("renders a plan without workStatus as [plan]", () => {
		const files = [makeAideFile("src/plan.aide", "plan", "3/5 done")];
		const tree = buildTree(files, "/project");

		expect(tree).toContain("plan.aide [plan] — 3/5 done");
	});

	it("renders an intent file carrying a stray workStatus as [intent]", () => {
		const files = [makeAideFile("src/.aide", "intent", "", "Spec", "approved")];
		const tree = buildTree(files, "/project");

		expect(tree).toContain(".aide [intent] — Spec");
		expect(tree).not.toContain("[intent:");
	});

	describe("approval tag", () => {
		it("tags a proposed intent spec as [intent: proposed]", () => {
			const files = [makeAideFile("src/.aide", "intent", "", "Draft spec", undefined, "proposed")];
			const tree = buildTree(files, "/project");

			expect(tree).toContain(".aide [intent: proposed] — Draft spec");
		});

		it.each<[string, SpecApproval | undefined]>([
			["approved", "approved"],
			["unreadable", "unreadable"],
			["absent", undefined],
		])("keeps an intent spec whose approval is %s as [intent]", (_label, approval) => {
			const files = [makeAideFile("src/.aide", "intent", "", "Spec", undefined, approval)];
			const tree = buildTree(files, "/project");

			expect(tree).toContain(".aide [intent] — Spec");
			expect(tree).not.toContain("[intent:");
		});

		it.each(["plan", "research"] as const)("ignores a stray approval on a %s file", (type) => {
			const files = [makeAideFile(`src/${type}.aide`, type, "Body", "Body", undefined, "proposed")];
			const tree = buildTree(files, "/project");

			expect(tree).toContain(`${type}.aide [${type}]`);
			expect(tree).not.toContain("proposed");
		});

		it("keeps the workStatus tag of a plan carrying a stray approval", () => {
			const files = [makeAideFile("src/plan.aide", "plan", "3/5 done", "", "approved", "proposed")];
			const tree = buildTree(files, "/project");

			expect(tree).toContain("plan.aide [plan: approved] — 3/5 done");
		});
	});

	describe("system and component specs", () => {
		it("renders all six kinds in the order system, component, intent, research, plan, todo", () => {
			const files = [
				makeAideFile("a/todo.aide", "todo", "Todo"),
				makeAideFile("a/plan.aide", "plan", "Plan"),
				makeAideFile("a/research.aide", "research", "Research"),
				makeAideFile("a/.aide", "intent", "", "Intent"),
				makeAideFile("a/component.aide", "component", "", "Component"),
				makeAideFile("a/system.aide", "system", "", "System"),
			];
			const lines = buildTree(files, "/project").split("\n");
			const order = ["[system]", "[component]", "[intent]", "[research]", "[plan]", "[todo]"].map((tag) =>
				lines.findIndex((l) => l.includes(tag)),
			);

			expect(order).toEqual([...order].sort((x, y) => x - y));
			expect(new Set(order).size).toBe(6);
			expect(order.every((i) => i > 0)).toBe(true);
		});

		it.each(["system", "component"] as const)("renders a %s spec with its description", (type) => {
			const files = [makeAideFile(`a/${type}.aide`, type, "", "Payments system")];

			expect(buildTree(files, "/project")).toContain(`${type}.aide [${type}] — Payments system`);
		});

		it.each(["system", "component"] as const)("tags a proposed %s spec as [%s: proposed]", (type) => {
			const files = [makeAideFile(`a/${type}.aide`, type, "", "Payments system", undefined, "proposed")];

			expect(buildTree(files, "/project")).toContain(`${type}.aide [${type}: proposed] — Payments system`);
		});

		it.each(
			(["system", "component"] as const).flatMap((type) =>
				(["approved", "unreadable", undefined] as const).map((approval) => [type, approval] as const),
			),
		)("keeps a %s spec whose approval is %s as a plain tag", (type, approval) => {
			const files = [makeAideFile(`a/${type}.aide`, type, "", "Payments system", undefined, approval)];
			const tree = buildTree(files, "/project");

			expect(tree).toContain(`${type}.aide [${type}] — Payments system`);
			expect(tree).not.toContain(`[${type}:`);
		});

		it.each(["system", "component"] as const)("prints no trailing dash for a %s spec with no description", (type) => {
			const files = [makeAideFile(`a/${type}.aide`, type)];
			const tree = buildTree(files, "/project");

			expect(tree).toContain(`${type}.aide [${type}]`);
			expect(tree).not.toContain(" — ");
		});

		it("renders a system file carrying a stray workStatus as [system]", () => {
			const files = [makeAideFile("a/system.aide", "system", "", "Payments system", "approved")];
			const tree = buildTree(files, "/project");

			expect(tree).toContain("system.aide [system] — Payments system");
			expect(tree).not.toContain("[system:");
		});
	});
});
