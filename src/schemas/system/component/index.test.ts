import { describe, it, expect } from "vitest";
import { parse } from "yaml";
import componentSchema from "./index.js";

function makeSurface(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		name: "session-records",
		description: "The session records the observer reads.",
		kind: "files",
		auth: ["local-user"],
		...overrides,
	};
}

function makeComponent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		source: "https://github.com/aidemd-mcp/aidemd-mcp",
		description: "The MCP server that writes the session records.",
		consumes: ["brain-md/surface/board-format"],
		provides: [makeSurface()],
		...overrides,
	};
}

const BRIDGE_PAGE = `
source: https://github.com/aidemd-mcp/aidemd-supervisor
description: "Holds a machine's session state in memory and is the machine's only outbound link."
consumes:
  - aidemd-mcp/surface/session-records
  - aidemd-supervisor/api/surface/supervisor-api
  - aidemd-cloud/api/surface/supervisor-api
  - aidemd-telemetry/surface/daily-ping
  - brain-md/surface/board-format
provides:
  - name: notice
    description: "Signals that a session record changed, so the change is acted on at once instead of at the next scan."
    kind: http
    auth: [local-user]
`;

const CLOUD_API_PAGE = `
source: https://github.com/aidemd-mcp/aidemd-cloud
description: "Serves machine connections and dashboards behind a hosted sign-in."
consumes: []
provides:
  - name: supervisor-api
    description: "A machine's live session state, pushed as it changes, and the commands that change it."
    kind: websocket
    auth: [bearer, session]
  - name: one-time-code
    description: "Trades a single-use code for a machine's lasting credential, so a machine is linked once."
    kind: http
    auth: [one-time-code]
`;

describe("componentSchema", () => {
	it("accepts the factory component", () => {
		expect(componentSchema.safeParse(makeComponent()).success).toBe(true);
	});

	it("accepts empty consumes and provides", () => {
		expect(componentSchema.safeParse(makeComponent({ consumes: [], provides: [] })).success).toBe(true);
	});

	it("accepts three provided surfaces", () => {
		const provides = [makeSurface({ name: "a" }), makeSurface({ name: "b" }), makeSurface({ name: "c" })];
		expect(componentSchema.safeParse(makeComponent({ provides })).success).toBe(true);
	});

	it.each(["source", "description", "consumes", "provides"])("rejects a missing %s and names it in the issue path", (key) => {
		const component = makeComponent();
		delete component[key];
		const result = componentSchema.safeParse(component);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual([key]);
	});

	it.each(["owns", "releasesAfter", "body", "name"])("rejects %s as an unknown key", (key) => {
		const result = componentSchema.safeParse(makeComponent({ [key]: "x" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
	});

	it.each(["../aidemd-mcp", "C:\\Code\\aidemd-mcp", "@aidemd-mcp/aidemd-mcp"])("rejects the source %s", (source) => {
		const result = componentSchema.safeParse(makeComponent({ source }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["source"]);
	});

	it("rejects two provided surfaces with one name at the duplicate's index", () => {
		const provides = [makeSurface(), makeSurface({ description: "Another." })];
		const result = componentSchema.safeParse(makeComponent({ provides }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["provides", 1]);
		expect(result.error?.issues[0]?.message).toBe("surface session-records is provided more than once");
	});

	it("rejects one reference consumed twice at the duplicate's index", () => {
		const reference = "brain-md/surface/board-format";
		const result = componentSchema.safeParse(makeComponent({ consumes: [reference, reference] }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["consumes", 1]);
		expect(result.error?.issues[0]?.message).toBe(`${reference} is consumed more than once`);
	});

	it.each([
		["the supervisor bridge page", BRIDGE_PAGE],
		["the cloud api page", CLOUD_API_PAGE],
	])("accepts %s from the aidemd-suite", (_name, yamlText) => {
		const result = componentSchema.safeParse(parse(yamlText));
		expect(result.error?.issues).toBeUndefined();
		expect(result.success).toBe(true);
	});
});
