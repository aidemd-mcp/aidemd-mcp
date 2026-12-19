import { describe, it, expect } from "vitest";
import componentSchema from "../../component/index.js";
import graphComponentSchema from "./index.js";

function makePage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		source: "https://github.com/aidemd-mcp/aidemd-supervisor",
		description: "Holds a machine's session state in memory and is the machine's only outbound link.",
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

function makeGraphComponent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		path: "aidemd-supervisor/bridge",
		parent: "aidemd-supervisor",
		file: "component/aidemd-supervisor/component/bridge/component.aide",
		page: makePage(),
		...overrides,
	};
}

describe("graphComponentSchema", () => {
	it("accepts a nested component and parses it to itself", () => {
		const result = graphComponentSchema.safeParse(makeGraphComponent());
		expect(result.success).toBe(true);
		expect(result.data).toEqual(makeGraphComponent());
	});

	it("accepts a top-level component with a null parent", () => {
		const component = makeGraphComponent({
			path: "aidemd-supervisor",
			parent: null,
			file: "component/aidemd-supervisor/component.aide",
		});
		expect(graphComponentSchema.safeParse(component).success).toBe(true);
	});

	it("accepts a null page", () => {
		expect(graphComponentSchema.safeParse(makeGraphComponent({ page: null })).success).toBe(true);
	});

	it("rejects a page with a local-folder source at the page's source with the source schema's message", () => {
		const page = makePage({ source: "./local/folder" });
		const result = graphComponentSchema.safeParse(makeGraphComponent({ page }));
		const expected = componentSchema.safeParse(page).error?.issues[0];
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["page", "source"]);
		expect(result.error?.issues[0]?.message).toBe(expected?.message);
	});

	it("rejects a page with a body-like extra key", () => {
		const result = graphComponentSchema.safeParse(makeGraphComponent({ page: makePage({ owns: "x" }) }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
		expect(result.error?.issues[0]?.path).toEqual(["page"]);
	});

	it("keeps a path that breaks the name rule as written", () => {
		const result = graphComponentSchema.safeParse(makeGraphComponent({ path: "Bad_Name", parent: null }));
		expect(result.success).toBe(true);
		expect(result.data?.path).toBe("Bad_Name");
	});

	it("rejects an empty path", () => {
		const result = graphComponentSchema.safeParse(makeGraphComponent({ path: "" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["path"]);
	});

	it("hands back what componentSchema handed back", () => {
		const parsed = componentSchema.parse(makePage());
		const result = graphComponentSchema.parse(makeGraphComponent({ page: parsed }));
		expect(result.page).toEqual(parsed);
	});
});
