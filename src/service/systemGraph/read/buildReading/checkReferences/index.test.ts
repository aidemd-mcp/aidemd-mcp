import { describe, expect, it } from "vitest";
import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, BrokenSystem } from "@/types/systemGraph/read/index.js";
import buildGraph from "../buildGraph/index.js";
import checkReferences from "./index.js";

const system: BrokenSystem = { broken: true, strategy: [] };

type Subcomponent = Extract<ComponentNode, { type: "subcomponent" }>;

function makeSurface(key: string) {
	return { key, type: "surface" as const, kind: ["http" as const], description: "A surface.", auth: ["none" as const] };
}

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
function makeQueue(keyPath: string, channels: Record<string, string[]>): ComponentNode {
	const provides = Object.entries(channels).map(([key, deadLettersFrom]) => ({
		key,
		type: "channel" as const,
		kind: ["poll" as const],
		description: "A channel.",
		auth: ["none" as const],
		schema: "https://example.com/schema.json",
		...(deadLettersFrom.length > 0 ? { deadLettersFrom } : {}),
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

/** The offered things of the world these cases share: an api surface and package, and a queue with two channels. */
function makeWorld(consumer: Partial<Subcomponent>, queueChannels: Record<string, string[]> = { work: [], dead: [] }): ComponentNode[] {
	return [
		makeComponent("app/api", { provides: [makeSurface("http")], publishes: [makePackage("contract")] }),
		makeQueue("app/jobs", queueChannels),
		makeComponent("app/web", consumer),
	];
}

const webFile = "component/app/component/web/component.aide";
const jobsFile = "component/app/component/jobs/component.aide";

describe("checkReferences", () => {
	describe("a reference to an item of the component's own", () => {
		it.each([
			["consumes", "app/web#provides/http"],
			["enqueues", "app/web#provides/http"],
			["dequeues", "app/web#provides/http"],
			["installs", "app/web#publishes/contract"],
		] as const)("reports %s", (field, reference) => {
			const nodes = makeWorld({ provides: [makeSurface("http")], publishes: [makePackage("contract")], [field]: [reference] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "reference-to-own-item",
					file: webFile,
					component: "app/web",
					field,
					reference,
					message: `app/web's ${field} names its own item ${reference}; it lists only what other components offer.`,
				},
			]);
		});

		it("reports only the own item when that item does not exist either", () => {
			const nodes = makeWorld({ consumes: ["app/web#provides/nope"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues.map((issue) => issue.rule)).toEqual(["reference-to-own-item"]);
		});
	});

	describe("a reference to a component that does not exist", () => {
		it.each([
			["consumes", "app/ghost#provides/http"],
			["enqueues", "app/ghost#provides/work"],
			["dequeues", "app/ghost#provides/work"],
			["installs", "app/ghost#publishes/contract"],
		] as const)("reports %s", (field, reference) => {
			const nodes = makeWorld({ [field]: [reference] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "reference-to-missing-component",
					file: webFile,
					component: "app/web",
					field,
					reference,
					message: `app/web's ${field} names ${reference}, but there is no component app/ghost.`,
				},
			]);
		});

		it("reports deadLettersFrom, with the channel that names it", () => {
			const nodes = makeWorld({}, { work: [], dead: ["app/ghost#provides/work"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "reference-to-missing-component",
					file: jobsFile,
					component: "app/jobs",
					field: "deadLettersFrom",
					item: "app/jobs#provides/dead",
					reference: "app/ghost#provides/work",
					message: "app/jobs#provides/dead's deadLettersFrom names app/ghost#provides/work, but there is no component app/ghost.",
				},
			]);
		});
	});

	describe("a reference to an item the component does not have", () => {
		it.each([
			["consumes", "app/api#provides/nope", "provides"],
			["enqueues", "app/jobs#provides/nope", "provides"],
			["dequeues", "app/jobs#provides/nope", "provides"],
			["installs", "app/api#publishes/nope", "publishes"],
		] as const)("reports %s", (field, reference, list) => {
			const nodes = makeWorld({ [field]: [reference] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "reference-to-missing-item",
					file: webFile,
					component: "app/web",
					field,
					reference,
					message: `app/web's ${field} names ${reference}, but ${reference.split("#")[0]} ${list} no such item.`,
				},
			]);
		});

		it("reports deadLettersFrom, with the channel that names it", () => {
			const nodes = makeWorld({}, { work: [], dead: ["app/jobs#provides/nope"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "reference-to-missing-item",
					file: jobsFile,
					component: "app/jobs",
					field: "deadLettersFrom",
					item: "app/jobs#provides/dead",
					reference: "app/jobs#provides/nope",
					message: "app/jobs#provides/dead's deadLettersFrom names app/jobs#provides/nope, but app/jobs provides no such item.",
				},
			]);
		});

		it("gives two channels of one queue naming the same missing item different messages", () => {
			const nodes = makeWorld({}, { work: [], n1: ["app/jobs#provides/zz"], n2: ["app/jobs#provides/zz"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues.map((issue) => issue.rule)).toEqual(["reference-to-missing-item", "reference-to-missing-item"]);
			expect(issues.map((issue) => issue.message)).toEqual([
				"app/jobs#provides/n1's deadLettersFrom names app/jobs#provides/zz, but app/jobs provides no such item.",
				"app/jobs#provides/n2's deadLettersFrom names app/jobs#provides/zz, but app/jobs provides no such item.",
			]);
		});

		it("looks for a published package among the publishes, not the provides", () => {
			const nodes = makeWorld({ installs: ["app/api#publishes/http"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues.map((issue) => issue.rule)).toEqual(["reference-to-missing-item"]);
		});
	});

	describe("a reference to an item of the wrong type", () => {
		it.each([
			["consumes", "app/jobs#provides/work", "channel", "surface"],
			["enqueues", "app/api#provides/http", "surface", "channel"],
			["dequeues", "app/api#provides/http", "surface", "channel"],
		] as const)("reports %s", (field, reference, found, needed) => {
			const nodes = makeWorld({ [field]: [reference] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "reference-to-wrong-type",
					file: webFile,
					component: "app/web",
					field,
					reference,
					message: `app/web's ${field} names ${reference}, which is a ${found}; it needs a ${needed}.`,
				},
			]);
		});

		it("reports deadLettersFrom, with the channel that names it", () => {
			const nodes = makeWorld({}, { work: [], dead: ["app/api#provides/http"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([
				{
					kind: "broken-rule",
					rule: "reference-to-wrong-type",
					file: jobsFile,
					component: "app/jobs",
					field: "deadLettersFrom",
					item: "app/jobs#provides/dead",
					reference: "app/api#provides/http",
					message: "app/jobs#provides/dead's deadLettersFrom names app/api#provides/http, which is a surface; it needs a channel.",
				},
			]);
		});
	});

	describe("a reference into a broken component", () => {
		it("is never reported, whatever it names and in whichever field", () => {
			const nodes = [
				...makeWorld({
					consumes: ["app/broken#provides/anything"],
					enqueues: ["app/broken#provides/anything"],
					dequeues: ["app/broken#provides/anything"],
					installs: ["app/broken#publishes/anything"],
				}).filter((node) => node.keyPath !== "app/jobs"),
				makeQueue("app/jobs", { work: ["app/broken#provides/anything"] }),
				makeBroken("app/broken"),
			];

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([]);
		});

		it("still reports a reference to a component that does not exist", () => {
			const nodes = [...makeWorld({ consumes: ["app/ghost#provides/http"] }), makeBroken("app/broken")];

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues.map((issue) => issue.rule)).toEqual(["reference-to-missing-component"]);
		});
	});

	describe("a channel that names itself", () => {
		it("is left to checkDeadLetters", () => {
			const nodes = makeWorld({}, { work: [], dead: ["app/jobs#provides/dead"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] });

			expect(issues).toEqual([]);
		});
	});

	describe("a reference into a folder that could not be listed", () => {
		const unreadableFolders = [{ path: "component/app/component/ghost", code: "EACCES" }];

		it.each(["app/ghost#provides/http", "app/ghost/deep#provides/http"])("is not reported when the component would be in the folder: %s", (reference) => {
			const nodes = makeWorld({ consumes: [reference] });

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders })).toEqual([]);
		});

		it("is reported for a component beside the folder, since folder names are compared whole", () => {
			const nodes = makeWorld({ consumes: ["app/ghostly#provides/http"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders });

			expect(issues.map((issue) => issue.rule)).toEqual(["reference-to-missing-component"]);
		});

		it("is reported for a missing component elsewhere", () => {
			const nodes = makeWorld({ enqueues: ["nowhere#provides/work"] });

			const issues = checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders });

			expect(issues.map((issue) => issue.rule)).toEqual(["reference-to-missing-component"]);
		});

		it("is not reported in deadLettersFrom either", () => {
			const nodes = makeWorld({}, { work: [], dead: ["app/ghost#provides/x"] });

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders })).toEqual([]);
		});
	});

	describe("legal references", () => {
		it("accepts deadLettersFrom naming another channel of the same queue", () => {
			const nodes = makeWorld({}, { work: [], dead: ["app/jobs#provides/work"] });

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] })).toEqual([]);
		});

		it("accepts deadLettersFrom naming a channel on another queue", () => {
			const nodes = [...makeWorld({}), makeQueue("app/redrive", { failed: ["app/jobs#provides/work"] })];

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] })).toEqual([]);
		});

		it("accepts one dead-letter channel receiving from two", () => {
			const nodes = makeWorld({}, { a: [], b: [], dead: ["app/jobs#provides/a", "app/jobs#provides/b"] });

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] })).toEqual([]);
		});

		it("accepts two components consuming each other", () => {
			const nodes = [
				makeComponent("app/x", { provides: [makeSurface("one")], consumes: ["app/y#provides/two"] }),
				makeComponent("app/y", { provides: [makeSurface("two")], consumes: ["app/x#provides/one"] }),
			];

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] })).toEqual([]);
		});

		it("accepts a child consuming its parent's surface", () => {
			const nodes = [
				makeComponent("app", { provides: [makeSurface("http")] }),
				makeComponent("app/child", { consumes: ["app#provides/http"] }),
			];

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] })).toEqual([]);
		});

		it("accepts one component enqueuing and dequeuing the same channel", () => {
			const nodes = makeWorld({ enqueues: ["app/jobs#provides/work"], dequeues: ["app/jobs#provides/work"] });

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] })).toEqual([]);
		});

		it("accepts the same key in provides and publishes, each found in its own list", () => {
			const nodes = [
				makeComponent("app/api", { provides: [makeSurface("shared")], publishes: [makePackage("shared")] }),
				makeComponent("app/web", { consumes: ["app/api#provides/shared"], installs: ["app/api#publishes/shared"] }),
			];

			expect(checkReferences({ graph: buildGraph({ system, nodes }), unreadableFolders: [] })).toEqual([]);
		});
	});
});
