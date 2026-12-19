import { describe, it, expect, expectTypeOf } from "vitest";
import type * as z from "zod";
import componentGraphSchema from "./index.js";

function makePage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		source: "https://github.com/aidemd-mcp/aidemd-supervisor",
		description: "Holds a machine's session state in memory.",
		consumes: ["aidemd-mcp/surface/session-records"],
		provides: [
			{
				name: "notice",
				description: "Signals that a session record changed.",
				kind: "http",
				auth: ["local-user"],
			},
		],
		...overrides,
	};
}

function makeGraph(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		system: {
			file: ".aide/system.aide",
			document: {
				scope: "The aidemd-suite system.",
				approval: "approved",
				name: "aidemd-suite",
				description: "The products that make AIDE sessions observable from anywhere.",
				intent: "Let a person see and steer AIDE sessions on any machine.",
			},
			interactionSequences: ["aidemd-mcp writes a session record, then aidemd-supervisor/bridge reads it."],
		},
		components: [
			{ path: "aidemd-mcp", parent: null, file: "component/aidemd-mcp/component.aide", page: makePage({ consumes: [] }) },
			{ path: "aidemd-supervisor", parent: null, file: "component/aidemd-supervisor/component.aide", page: makePage() },
			{
				path: "aidemd-supervisor/bridge",
				parent: "aidemd-supervisor",
				file: "component/aidemd-supervisor/component/bridge/component.aide",
				page: makePage(),
			},
		],
		consumes: [
			{
				consumer: "aidemd-mcp",
				reference: "aidemd-supervisor/bridge/surface/notice",
				provider: "aidemd-supervisor/bridge",
				surface: "notice",
				resolution: "resolved",
			},
		],
		faults: [
			{
				file: "component/aidemd-mcp/component.aide",
				rule: "invalid-field",
				message: "must not be empty",
				field: "description",
			},
		],
		...overrides,
	};
}

describe("componentGraphSchema", () => {
	it("accepts the factory graph and parses it to itself", () => {
		const result = componentGraphSchema.safeParse(makeGraph());
		expect(result.success).toBe(true);
		expect(result.data).toEqual(makeGraph());
	});

	it("accepts an empty project shape", () => {
		const result = componentGraphSchema.safeParse({ system: null, components: [], consumes: [], faults: [] });
		expect(result.success).toBe(true);
	});

	it("accepts a null page with an unresolved consume and its unresolved-consume fault", () => {
		const graph = makeGraph({
			components: [{ path: "aidemd-mcp", parent: null, file: "component/aidemd-mcp/component.aide", page: null }],
			consumes: [
				{
					consumer: "aidemd-mcp",
					reference: "aidemd-cloud/surface/api",
					provider: "aidemd-cloud",
					surface: "api",
					resolution: "unresolved",
				},
			],
			faults: [
				{
					file: "component/aidemd-mcp/component.aide",
					rule: "unresolved-consume",
					message: "no provided surface answers aidemd-cloud/surface/api",
					component: "aidemd-mcp",
					surface: "aidemd-cloud/surface/api",
				},
			],
		});
		const result = componentGraphSchema.safeParse(graph);
		expect(result.success).toBe(true);
		expect(result.data).toEqual(graph);
	});

	it("rejects a missing faults key at faults", () => {
		const { faults: _faults, ...graph } = makeGraph();
		const result = componentGraphSchema.safeParse(graph);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["faults"]);
	});

	it("rejects a fault with a rule outside the list at its rule", () => {
		const result = componentGraphSchema.safeParse(
			makeGraph({ faults: [{ file: "a.aide", rule: "unknown", message: "broken" }] }),
		);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["faults", 0, "rule"]);
	});

	it("rejects an unknown top-level key", () => {
		const result = componentGraphSchema.safeParse(makeGraph({ extra: true }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
	});

	it("embeds the format's parsed shapes as they are: input equals output", () => {
		expectTypeOf<z.input<typeof componentGraphSchema>>().toEqualTypeOf<z.output<typeof componentGraphSchema>>();
	});
});
