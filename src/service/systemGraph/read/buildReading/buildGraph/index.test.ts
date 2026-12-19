import { describe, expect, it } from "vitest";
import { channelPort, edge, publishesPort, surfacePort } from "@/schemas/systemGraph/index.js";
import type { ComponentNode } from "@/types/systemGraph/index.js";
import type { BrokenNode, BrokenSystem, SystemIntent } from "@/types/systemGraph/read/index.js";
import buildGraph from "./index.js";

const system: SystemIntent = { key: "audits", name: "Audits", description: "The audits system.", strategy: [] } as unknown as SystemIntent;

function makeSurface(key: string) {
	return { key, type: "surface" as const, kind: ["mcp" as const], description: "A surface.", auth: ["none" as const] };
}

function makeChannel(key: string) {
	return {
		key,
		type: "channel" as const,
		kind: ["poll" as const],
		description: "A channel.",
		auth: ["none" as const],
		schema: "https://example.com/schema.json",
	};
}

function makePackage(key: string) {
	return { key, description: "A package.", location: `npm:@owner/${key}` };
}

function makeConsumer(keyPath: string, overrides: Partial<Extract<ComponentNode, { type: "project" }>> = {}): ComponentNode {
	return {
		keyPath,
		type: "project",
		name: keyPath,
		source: "git@github.com:owner/repo.git",
		description: "A component.",
		consumes: [],
		provides: [],
		...overrides,
	};
}

function makeQueue(keyPath: string, keys: string[]): ComponentNode {
	return {
		keyPath,
		type: "queue",
		name: keyPath,
		source: "git@github.com:owner/repo.git",
		description: "A queue.",
		provides: keys.map(makeChannel) as [ReturnType<typeof makeChannel>, ...ReturnType<typeof makeChannel>[]],
	};
}

describe("buildGraph", () => {
	it("keeps the system as given and sorts nodes by key path in code-unit order", () => {
		const nodes = [makeConsumer("b"), makeConsumer("a/z"), makeConsumer("a"), makeConsumer("Z")];

		const graph = buildGraph({ system, nodes });

		expect(graph.system).toBe(system);
		expect(graph.nodes.map((node) => node.keyPath)).toEqual(["Z", "a", "a/z", "b"]);
	});

	it("does not change the nodes it is given", () => {
		const nodes = [makeConsumer("b"), makeConsumer("a")];
		const before = structuredClone(nodes);

		buildGraph({ system, nodes });

		expect(nodes).toEqual(before);
	});

	it("gives the same graph for the same nodes in another order", () => {
		const nodes = [
			makeConsumer("a", { provides: [makeSurface("api")] }),
			makeQueue("b", ["jobs"]),
			makeConsumer("c", { consumes: ["a#provides/api"] }),
		];

		expect(buildGraph({ system, nodes: [...nodes].reverse() })).toEqual(buildGraph({ system, nodes }));
	});

	it("makes one port per provides and publishes item, in node order then provides then publishes", () => {
		const nodes = [
			makeConsumer("b", { provides: [makeSurface("api")], publishes: [makePackage("contract")] }),
			makeQueue("a", ["jobs", "dead"]),
		];

		const { ports } = buildGraph({ system, nodes });

		expect(ports.map((port) => [port.node, port.key])).toEqual([
			["a", "jobs"],
			["a", "dead"],
			["b", "api"],
			["b", "contract"],
		]);
		expect(channelPort.safeParse(ports[0]).success).toBe(true);
		expect(surfacePort.safeParse(ports[2]).success).toBe(true);
		expect(publishesPort.safeParse(ports[3]).success).toBe(true);
	});

	it("makes one edge per reference, in node order then consumes, enqueues, dequeues, installs", () => {
		const nodes = [
			makeConsumer("b", { consumes: ["a#provides/api"], installs: ["a#publishes/contract"] }),
			makeConsumer("a", { consumes: ["b#provides/two", "b#provides/one"], dequeues: ["q#provides/jobs"], enqueues: ["q#provides/jobs"] }),
		];

		const { edges } = buildGraph({ system, nodes });

		expect(edges.map((each) => [each.source, each.relation, each.target])).toEqual([
			["a", "consumes", "b#provides/two"],
			["a", "consumes", "b#provides/one"],
			["a", "enqueues", "q#provides/jobs"],
			["a", "dequeues", "q#provides/jobs"],
			["b", "consumes", "a#provides/api"],
			["b", "installs", "a#publishes/contract"],
		]);
		for (const each of edges) expect(edge.safeParse(each).success).toBe(true);
	});

	it("keeps an edge whose target resolves to nothing", () => {
		const { edges } = buildGraph({ system, nodes: [makeConsumer("a", { consumes: ["nowhere#provides/api"] })] });

		expect(edges).toEqual([{ source: "a", target: "nowhere#provides/api", relation: "consumes" }]);
	});

	it("gives a broken node a place but no ports and no edges", () => {
		const broken: BrokenNode = { keyPath: "a", broken: true };

		const graph = buildGraph({ system, nodes: [broken] });

		expect(graph.nodes).toEqual([{ keyPath: "a", broken: true }]);
		expect(graph.ports).toEqual([]);
		expect(graph.edges).toEqual([]);
	});

	it("keeps same-named components under different parents apart, with their ports and edges", () => {
		const nodes = [
			makeConsumer("one/api", { provides: [makeSurface("http")], consumes: ["one#provides/root"] }),
			makeConsumer("two/api", { provides: [makeSurface("http")], consumes: ["two#provides/root"] }),
		];

		const graph = buildGraph({ system, nodes });

		expect(graph.nodes.map((node) => node.keyPath)).toEqual(["one/api", "two/api"]);
		expect(graph.ports.map((port) => port.node)).toEqual(["one/api", "two/api"]);
		expect(graph.edges.map((each) => each.source)).toEqual(["one/api", "two/api"]);
	});

	it("carries a broken system through unchanged", () => {
		const broken: BrokenSystem = { broken: true, strategy: ["one"] };

		expect(buildGraph({ system: broken, nodes: [] }).system).toBe(broken);
	});
});
