import { describe, expect, it } from "vitest";
import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, BrokenSystem, Issue, KnownLists } from "@/types/systemGraph/read/index.js";
import buildGraph from "../buildGraph/index.js";
import findSuspects from "./index.js";

const system: BrokenSystem = { broken: true, strategy: [] };

type Subcomponent = Extract<ComponentNode, { type: "subcomponent" }>;

function makePackage(key: string) {
	return { key, description: "A package.", location: `npm:@owner/${key}` };
}

function makeComponent(keyPath: string, overrides: Partial<Subcomponent> = {}): ComponentNode {
	return {
		keyPath,
		type: "subcomponent",
		name: keyPath,
		source: "git@github.com:owner/repo.git",
		description: "A component.",
		consumes: [],
		provides: [],
		...overrides,
	};
}

/** A queue; each channel is named by its key and lists the channels it takes dead letters from. */
function makeQueue(keyPath: string, channels: Record<string, string[] | undefined>): ComponentNode {
	const provides = Object.entries(channels).map(([key, deadLettersFrom]) => ({
		key,
		type: "channel" as const,
		kind: ["poll" as const],
		description: "A channel.",
		auth: ["none" as const],
		schema: "https://example.com/schema.json",
		...(deadLettersFrom === undefined ? {} : { deadLettersFrom }),
	}));
	return {
		keyPath,
		type: "queue",
		name: keyPath,
		source: "git@github.com:owner/repo.git",
		description: "A queue.",
		provides: provides as [(typeof provides)[number], ...(typeof provides)[number][]],
	};
}

function makeBroken(keyPath: string): BrokenNode {
	return { keyPath, broken: true };
}

const jobsFile = "component/app/component/jobs/component.aide";
const apiFile = "component/app/component/api/component.aide";
const work = "app/jobs#provides/work";
const dead = "app/jobs#provides/dead";
const contract = "app/api#publishes/contract";
const NONE_KNOWN: KnownLists = { enqueues: null, dequeues: null, installs: null };

function find(nodes: (ComponentNode | BrokenNode)[], knownLists: KnownLists[] = []): Issue[] {
	return findSuspects({ graph: buildGraph({ system, nodes }), knownLists });
}

/** The rule and item of each suspect issue. */
function about(issues: Issue[]): [string, string][] {
	return issues.map((issue) => [issue.rule, "item" in issue ? issue.item : ""]);
}

describe("findSuspects", () => {
	it("reports a channel nothing enqueues, and no other issue for it", () => {
		const issues = find([makeQueue("app/jobs", { work: undefined })]);

		expect(issues).toEqual([
			{ kind: "suspect", rule: "channel-never-enqueued", file: jobsFile, component: "app/jobs", item: work, message: `Nothing enqueues ${work}.` },
		]);
	});

	it("reports a channel that is enqueued and never dequeued", () => {
		const issues = find([makeQueue("app/jobs", { work: undefined }), makeComponent("app/web", { enqueues: [work] })]);

		expect(issues).toEqual([
			{
				kind: "suspect",
				rule: "channel-never-dequeued",
				file: jobsFile,
				component: "app/jobs",
				item: work,
				message: `${work} is enqueued, but nothing dequeues it.`,
			},
		]);
	});

	it("reports a package nothing installs", () => {
		const issues = find([makeComponent("app/api", { publishes: [makePackage("contract")] })]);

		expect(issues).toEqual([
			{ kind: "suspect", rule: "package-never-installed", file: apiFile, component: "app/api", item: contract, message: `Nothing installs ${contract}.` },
		]);
	});

	it("reports nothing for a channel that is enqueued and dequeued, or a package that is installed", () => {
		const issues = find([
			makeQueue("app/jobs", { work: undefined }),
			makeComponent("app/api", { publishes: [makePackage("contract")] }),
			makeComponent("app/web", { enqueues: [work], installs: [contract] }),
			makeComponent("app/worker", { dequeues: [work] }),
		]);

		expect(issues).toEqual([]);
	});

	it("counts an edge as the other half even when the edge has an issue of its own", () => {
		const issues = find([makeQueue("app/jobs", { work: undefined }), makeComponent("app/web", { enqueues: [work], dequeues: [work] })]);

		expect(issues).toEqual([]);
	});

	it("never reports a dead-letter channel that nobody enqueues or dequeues", () => {
		const issues = find([makeQueue("app/jobs", { work: undefined, dead: [work] }), makeComponent("app/web", { enqueues: [work] })]);

		expect(about(issues)).toEqual([["channel-never-dequeued", work]]);
	});

	it("does not take an empty deadLettersFrom for a dead-letter channel", () => {
		const issues = find([makeQueue("app/jobs", { work: [] })]);

		expect(issues.map((issue) => issue.rule)).toEqual(["channel-never-enqueued"]);
	});

	it("reports the items in port order, which follows the key paths of their components", () => {
		const issues = find([makeQueue("app/jobs", { work: undefined, other: undefined }), makeComponent("app/api", { publishes: [makePackage("contract")] })]);

		expect(about(issues)).toEqual([
			["package-never-installed", contract],
			["channel-never-enqueued", work],
			["channel-never-enqueued", "app/jobs#provides/other"],
		]);
	});

	describe("held back by a broken component's unread list", () => {
		it.each([
			["channel-never-enqueued", "enqueues", [makeQueue("app/jobs", { work: undefined })]],
			["channel-never-dequeued", "dequeues", [makeQueue("app/jobs", { work: undefined }), makeComponent("app/web", { enqueues: [work] })]],
			["package-never-installed", "installs", [makeComponent("app/api", { publishes: [makePackage("contract")] })]],
		] as const)("holds back %s when the %s list is not known", (rule, list, nodes) => {
			expect(find([...nodes])[0]?.rule).toBe(rule);

			const issues = find([...nodes, makeBroken("app/web2")], [{ ...NONE_KNOWN, enqueues: [], dequeues: [], installs: [], [list]: null }]);

			expect(issues).toEqual([]);
		});

		it.each([
			["enqueues", [makeQueue("app/jobs", { work: undefined })], work],
			["dequeues", [makeQueue("app/jobs", { work: undefined }), makeComponent("app/web", { enqueues: [work] })], work],
			["installs", [makeComponent("app/api", { publishes: [makePackage("contract")] })], contract],
		] as const)("holds back when the known %s list names the item", (list, nodes, item) => {
			const issues = find([...nodes, makeBroken("app/web2")], [{ enqueues: [], dequeues: [], installs: [], [list]: [item] }]);

			expect(issues).toEqual([]);
		});

		it("still reports when every list of the broken component is known and none names the item", () => {
			const issues = find(
				[makeQueue("app/jobs", { work: undefined }), makeComponent("app/api", { publishes: [makePackage("contract")] }), makeBroken("app/web")],
				[{ enqueues: ["app/jobs#provides/other"], dequeues: [], installs: [] }],
			);

			expect(issues.map((issue) => issue.rule)).toEqual(["package-never-installed", "channel-never-enqueued"]);
		});

		it("holds an item back when any one of several broken components could hold the missing half", () => {
			const issues = find(
				[makeQueue("app/jobs", { work: undefined })],
				[{ enqueues: [], dequeues: [], installs: [] }, { ...NONE_KNOWN }],
			);

			expect(issues).toEqual([]);
		});

		it("holds back nothing and reports a channel nobody enqueues when the list is known and empty", () => {
			const issues = find([makeQueue("app/jobs", { work: undefined })], [{ enqueues: [], dequeues: null, installs: null }]);

			expect(issues.map((issue) => issue.rule)).toEqual(["channel-never-enqueued"]);
		});

		it("does not report never-dequeued for a channel nobody enqueues, even when its enqueues are held back", () => {
			const issues = find([makeQueue("app/jobs", { work: undefined })], [{ enqueues: null, dequeues: [], installs: [] }]);

			expect(issues).toEqual([]);
		});
	});
});
