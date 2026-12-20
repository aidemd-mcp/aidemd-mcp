import { describe, expect, it } from "vitest";
import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, BrokenSystem, Issue } from "@/types/systemGraph/read/index.js";
import buildGraph from "../buildGraph/index.js";
import checkDeadLetters from "./index.js";

const system: BrokenSystem = { broken: true, strategy: [] };

/** A queue; each channel is named by its key and lists the channels it takes dead letters from. */
function makeQueue(keyPath: string, channels: Record<string, string[]>): ComponentNode {
	const provides = Object.entries(channels).map(([key, deadLettersFrom]) => ({
		key,
		type: "channel" as const,
		kind: ["poll" as const],
		description: "A channel.",
		auth: ["none" as const],
		schema: "https://example.com/schema.json",
		deadLettersFrom,
	}));
	return {
		keyPath,
		role: "queue",
		name: keyPath,
		source: "git@github.com:owner/repo.git",
		description: "A queue.",
		provides: provides as [(typeof provides)[number], ...(typeof provides)[number][]],
	};
}

function makeBroken(keyPath: string): BrokenNode {
	return { keyPath, broken: true };
}

function check(nodes: (ComponentNode | BrokenNode)[]): Issue[] {
	return checkDeadLetters({ graph: buildGraph({ system, nodes }) });
}

/** The rule, item and reference of each issue, which every issue these checks give carries. */
function about(issues: Issue[]): [string, string, string | undefined][] {
	return issues.map((issue) => [issue.rule, "item" in issue ? issue.item : "", "reference" in issue ? issue.reference : undefined]);
}

const jobs = (channel: string) => `app/jobs#provides/${channel}`;

describe("checkDeadLetters", () => {
	describe("dead-letters-from-itself", () => {
		it("reports a channel naming itself, and not as a loop", () => {
			const issues = check([makeQueue("app/jobs", { dead: [jobs("dead")] })]);

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "dead-letters-from-itself",
					file: "component/app/component/jobs/component.aide",
					component: "app/jobs",
					item: jobs("dead"),
					message: "app/jobs#provides/dead names itself in deadLettersFrom.",
				},
			]);
		});

		it("does not count a channel naming itself toward dead-lettered-twice", () => {
			const issues = check([makeQueue("app/jobs", { a: [jobs("a")], d: [jobs("a")] })]);

			expect(about(issues)).toEqual([["dead-letters-from-itself", jobs("a"), undefined]]);
		});
	});

	describe("dead-lettered-twice", () => {
		it("reports each of two channels naming one channel", () => {
			const issues = check([makeQueue("app/jobs", { a: [], d1: [jobs("a")], d2: [jobs("a")] })]);

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "dead-lettered-twice",
					file: "component/app/component/jobs/component.aide",
					component: "app/jobs",
					item: jobs("d1"),
					reference: jobs("a"),
					message: "app/jobs#provides/d1 takes dead letters from app/jobs#provides/a, and so does app/jobs#provides/d2.",
				},
				{
					kind: "broken-rule",
					rule: "dead-lettered-twice",
					file: "component/app/component/jobs/component.aide",
					component: "app/jobs",
					item: jobs("d2"),
					reference: jobs("a"),
					message: "app/jobs#provides/d2 takes dead letters from app/jobs#provides/a, and so does app/jobs#provides/d1.",
				},
			]);
		});

		it("joins the others with commas when three name one channel", () => {
			const issues = check([makeQueue("app/jobs", { a: [], d1: [jobs("a")], d2: [jobs("a")], d3: [jobs("a")] })]);

			expect(issues).toHaveLength(3);
			expect(issues[0]!.message).toBe(
				"app/jobs#provides/d1 takes dead letters from app/jobs#provides/a, and so does app/jobs#provides/d2, app/jobs#provides/d3.",
			);
		});

		it("reports channels on two queues naming one channel", () => {
			const issues = check([
				makeQueue("app/jobs", { a: [] }),
				makeQueue("app/redrive", { failed: [jobs("a")] }),
				makeQueue("app/audit", { failed: [jobs("a")] }),
			]);

			expect(about(issues)).toEqual([
				["dead-lettered-twice", "app/audit#provides/failed", jobs("a")],
				["dead-lettered-twice", "app/redrive#provides/failed", jobs("a")],
			]);
		});

		it("does not count a reference to an item of a broken component", () => {
			const reference = "app/broken#provides/anything";

			expect(check([makeQueue("app/jobs", { d1: [reference], d2: [reference] }), makeBroken("app/broken")])).toEqual([]);
		});

		it("does not count a reference to a component that does not exist", () => {
			const reference = "app/ghost#provides/anything";

			expect(check([makeQueue("app/jobs", { d1: [reference], d2: [reference] })])).toEqual([]);
		});

		it("does not count a reference to a channel the graph does not have", () => {
			expect(check([makeQueue("app/jobs", { d1: [jobs("nope")], d2: [jobs("nope")] })])).toEqual([]);
		});
	});

	describe("dead-letter-loop", () => {
		it("reports one issue on each channel of a loop of two", () => {
			const issues = check([makeQueue("app/jobs", { a: [jobs("b")], b: [jobs("a")] })]);

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "dead-letter-loop",
					file: "component/app/component/jobs/component.aide",
					component: "app/jobs",
					item: jobs("a"),
					reference: jobs("b"),
					message: "app/jobs#provides/a takes dead letters from app/jobs#provides/b, whose deadLettersFrom leads back to app/jobs#provides/a.",
				},
				{
					kind: "broken-rule",
					rule: "dead-letter-loop",
					file: "component/app/component/jobs/component.aide",
					component: "app/jobs",
					item: jobs("b"),
					reference: jobs("a"),
					message: "app/jobs#provides/b takes dead letters from app/jobs#provides/a, whose deadLettersFrom leads back to app/jobs#provides/b.",
				},
			]);
		});

		it("reports one issue on each channel of a loop of three", () => {
			const issues = check([makeQueue("app/jobs", { a: [jobs("b")], b: [jobs("c")], c: [jobs("a")] })]);

			expect(about(issues)).toEqual([
				["dead-letter-loop", jobs("a"), jobs("b")],
				["dead-letter-loop", jobs("b"), jobs("c")],
				["dead-letter-loop", jobs("c"), jobs("a")],
			]);
		});

		it("reports a loop across two queues", () => {
			const issues = check([makeQueue("app/jobs", { a: ["app/redrive#provides/b"] }), makeQueue("app/redrive", { b: [jobs("a")] })]);

			expect(about(issues)).toEqual([
				["dead-letter-loop", jobs("a"), "app/redrive#provides/b"],
				["dead-letter-loop", "app/redrive#provides/b", jobs("a")],
			]);
		});

		it("does not report a channel that only feeds a loop, nor one a loop feeds", () => {
			const issues = check([makeQueue("app/jobs", { a: [jobs("b")], b: [jobs("a")], feeds: [jobs("a")], fed: [] }), makeQueue("app/redrive", { x: [jobs("fed")] })]);

			expect(about(issues).filter(([rule]) => rule === "dead-letter-loop")).toEqual([
				["dead-letter-loop", jobs("a"), jobs("b")],
				["dead-letter-loop", jobs("b"), jobs("a")],
			]);
		});
	});

	describe("legal dead letters", () => {
		it("accepts deadLettersFrom naming another channel of the same queue", () => {
			expect(check([makeQueue("app/jobs", { work: [], dead: [jobs("work")] })])).toEqual([]);
		});

		it("accepts deadLettersFrom naming a channel on another queue", () => {
			expect(check([makeQueue("app/jobs", { work: [] }), makeQueue("app/redrive", { failed: [jobs("work")] })])).toEqual([]);
		});

		it("accepts one dead-letter channel receiving from two", () => {
			expect(check([makeQueue("app/jobs", { a: [], b: [], dead: [jobs("a"), jobs("b")] })])).toEqual([]);
		});

		it("accepts a chain of dead letters that ends", () => {
			expect(check([makeQueue("app/jobs", { a: [], b: [jobs("a")], c: [jobs("b")] })])).toEqual([]);
		});

		it("accepts channels with no deadLettersFrom", () => {
			expect(check([makeQueue("app/jobs", { a: [], b: [] })])).toEqual([]);
		});
	});
});
