import * as z from "zod";
import { describe, it, expect } from "vitest";
import component from "./index.js";
import system from "../system/index.js";

const SOURCE = "https://github.com/aidemd-mcp/aidemd-mcp";

const makeSurface = (overrides: Record<string, unknown> = {}) => ({
	key: "session-records",
	type: "surface",
	description: "Each session's logs, presence and status on disk.",
	kind: ["files"],
	auth: ["local-user"],
	...overrides,
});

const makeChannel = (overrides: Record<string, unknown> = {}) => ({
	key: "audit-website",
	type: "channel",
	description: "{ websiteId }: crawl and audit one site.",
	kind: ["listen"],
	auth: ["basic"],
	schema: "https://example.com/schemas/audit-website.json",
	...overrides,
});

const makePublishes = (overrides: Record<string, unknown> = {}) => ({
	key: "system-specification-graph-contract",
	description: "The schemas of the system specification graph.",
	location: "npm:@aidemd-mcp/system-specification-graph-contract",
	...overrides,
});

const makeProject = (overrides: Record<string, unknown> = {}) => ({
	name: "AIDE MCP Server",
	role: "project",
	source: SOURCE,
	description: "Serves AIDE's tools to coding agents.",
	consumes: ["aidemd-supervisor/bridge#provides/notice", "brain-md#provides/brain-tools"],
	provides: [makeSurface()],
	...overrides,
});

const makeSubcomponent = (overrides: Record<string, unknown> = {}) => ({
	name: "Worker API",
	role: "subcomponent",
	source: SOURCE,
	description: "Takes job requests and puts them on the audit channels.",
	consumes: [],
	provides: [
		makeSurface({
			key: "enqueue-jobs",
			description: "Takes job requests as { queue, jobs, priority } and checks each against its channel's payload.",
			kind: ["http"],
			auth: ["api-key"],
		}),
	],
	enqueues: ["audits/rabbitmq#provides/audit-website"],
	...overrides,
});

const makeWorker = (overrides: Record<string, unknown> = {}) =>
	makeSubcomponent({
		name: "Audit Worker",
		description: "Takes audit jobs off the channel and runs them.",
		provides: [],
		enqueues: undefined,
		dequeues: ["audits/rabbitmq#provides/audit-website"],
		...overrides,
	});

const makeQueue = (overrides: Record<string, unknown> = {}) => ({
	name: "Audit Job Channels",
	role: "queue",
	source: SOURCE,
	description: "The audits job channels, run on RabbitMQ.",
	provides: [
		makeChannel(),
		makeChannel({
			key: "audit-website-dead",
			description: "audit-website jobs the worker rejected; same payload.",
			kind: ["poll"],
			deadLettersFrom: ["audits/rabbitmq#provides/audit-website"],
		}),
	],
	...overrides,
});

describe("component accepts", () => {
	it.each([
		["the aidemd-mcp project", makeProject()],
		["the worker-api subcomponent", makeSubcomponent()],
		["the worker subcomponent", makeWorker()],
		["the rabbitmq queue", makeQueue()],
		["a project with empty consumes and provides", makeProject({ consumes: [], provides: [] })],
		["a project with dequeues", makeProject({ dequeues: ["audits/rabbitmq#provides/audit-website"] })],
		["a project with publishes and installs", makeProject({ publishes: [makePublishes()], installs: ["aidemd-mcp#publishes/contract"] })],
		["a subcomponent with publishes and installs", makeSubcomponent({ publishes: [makePublishes()], installs: ["aidemd-mcp#publishes/contract"] })],
		["a project with empty publishes and installs", makeProject({ publishes: [], installs: [] })],
		["a subcomponent with empty publishes and installs", makeSubcomponent({ publishes: [], installs: [] })],
		["a project with no source", makeProject({ source: undefined })],
		["a subcomponent with no source", makeSubcomponent({ source: undefined })],
		["a queue with no source", makeQueue({ source: undefined })],
	])("%s", (_name, value) => {
		expect(component.safeParse(value).success).toBe(true);
	});
});

describe("component refuses", () => {
	it.each([
		["a key field", makeProject({ key: "aidemd-mcp" })],
		["a missing name", makeProject({ name: undefined })],
		["an unknown role", makeProject({ role: "library" })],
		["a missing role", makeProject({ role: undefined })],
		["a project with type in place of role", makeProject({ role: undefined, type: "project" })],
		["a project with both role and type", makeProject({ type: "project" })],
		["an empty source", makeProject({ source: "" })],
		["a source that is a local folder", makeProject({ source: "./local" })],
		["a project with a channel in provides", makeProject({ provides: [makeChannel()] })],
		["a subcomponent with a channel in provides", makeSubcomponent({ provides: [makeChannel()] })],
		["a project with a missing consumes", makeProject({ consumes: undefined })],
		["a project with a missing provides", makeProject({ provides: undefined })],
		["a project with duplicate provides keys", makeProject({ provides: [makeSurface(), makeSurface()] })],
		[
			"a project with a duplicate consumes value",
			makeProject({ consumes: ["brain-md#provides/brain-tools", "brain-md#provides/brain-tools"] }),
		],
		["a consumes value that is not a port reference", makeProject({ consumes: ["brain-md"] })],
		["a queue with consumes []", makeQueue({ consumes: [] })],
		["a queue with enqueues", makeQueue({ enqueues: ["audits/rabbitmq#provides/audit-website"] })],
		["a queue with dequeues", makeQueue({ dequeues: ["audits/rabbitmq#provides/audit-website"] })],
		["a queue with publishes []", makeQueue({ publishes: [] })],
		["a queue with installs []", makeQueue({ installs: [] })],
		["a project with a duplicate publishes key", makeProject({ publishes: [makePublishes(), makePublishes()] })],
		["a project with a duplicate installs value", makeProject({ installs: ["a#publishes/b", "a#publishes/b"] })],
		["a project with an installs value that points at provides", makeProject({ installs: ["a#provides/b"] })],
		["a queue with a surface item", makeQueue({ provides: [makeSurface()] })],
		["a queue with provides []", makeQueue({ provides: [] })],
		["a queue with a missing provides", makeQueue({ provides: undefined })],
	])("%s", (_name, value) => {
		expect(component.safeParse(value).success).toBe(false);
	});
});

type JsonNode = { [key: string]: unknown };

const emitted = z.toJSONSchema(component) as JsonNode & { $defs: Record<string, JsonNode> };

const walk = (node: unknown, visit: (value: JsonNode, path: string[]) => void, path: string[] = []): void => {
	if (Array.isArray(node)) {
		node.forEach((item, index) => walk(item, visit, [...path, String(index)]));
		return;
	}
	if (node !== null && typeof node === "object") {
		visit(node as JsonNode, path);
		for (const [key, value] of Object.entries(node)) walk(value, visit, [...path, key]);
	}
};

const propertiesOf = (name: string) => (emitted.$defs[name] as { properties: Record<string, JsonNode> }).properties;

describe("component emission", () => {
	it("is Draft 2020-12", () => {
		expect(emitted.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
	});

	it("has no allOf anywhere", () => {
		const found: string[] = [];
		walk(emitted, (value, path) => {
			if ("allOf" in value) found.push(path.join("/"));
		});
		expect(found).toEqual([]);
	});

	it("is a oneOf of three refs to the three frontmatter definitions", () => {
		expect(emitted.oneOf).toEqual([
			{ $ref: "#/$defs/Project" },
			{ $ref: "#/$defs/Subcomponent" },
			{ $ref: "#/$defs/Queue" },
		]);
	});

	it.each([
		["Project", ["name", "role", "source", "description", "provides", "consumes", "enqueues", "dequeues", "publishes", "installs"]],
		["Subcomponent", ["name", "role", "source", "description", "provides", "consumes", "enqueues", "dequeues", "publishes", "installs"]],
		["Queue", ["name", "role", "source", "description", "provides"]],
		["Surface", ["key", "type", "description", "kind", "auth", "docs"]],
		["Channel", ["key", "type", "description", "kind", "auth", "docs", "schema", "deadLettersFrom"]],
		["PublishesItem", ["key", "description", "location", "docs"]],
	])("%s lists its own fields and is closed", (name, fields) => {
		const def = emitted.$defs[name] as { properties: Record<string, unknown>; additionalProperties: boolean };
		expect(Object.keys(def.properties).sort()).toEqual([...fields].sort());
		expect(def.additionalProperties).toBe(false);
	});

	it.each(["Project", "Subcomponent"])("%s lists publishes and installs as optional properties", (name) => {
		const def = emitted.$defs[name] as { properties: Record<string, unknown>; required: string[] };
		expect(Object.keys(def.properties)).toEqual(expect.arrayContaining(["publishes", "installs"]));
		expect(def.required).not.toContain("publishes");
		expect(def.required).not.toContain("installs");
	});

	it.each(["Project", "Subcomponent", "Queue"])("%s lists source as an optional property", (name) => {
		const def = emitted.$defs[name] as { properties: Record<string, unknown>; required: string[] };
		expect(def.properties).toHaveProperty("source");
		expect(def.required).not.toContain("source");
	});

	it("Queue has neither publishes nor installs", () => {
		const def = emitted.$defs.Queue as { properties: Record<string, unknown> };
		expect(def.properties).not.toHaveProperty("publishes");
		expect(def.properties).not.toHaveProperty("installs");
	});

	it("keys publishes by key and marks installs as a unique set", () => {
		for (const name of ["Project", "Subcomponent"]) {
			expect(propertiesOf(name).publishes?.["x-aide-key"]).toBe("key");
			expect(propertiesOf(name).publishes).not.toHaveProperty("uniqueItems");
			expect(propertiesOf(name).installs?.uniqueItems).toBe(true);
		}
	});

	it("closes PublishesItem and requires every field but docs", () => {
		const def = emitted.$defs.PublishesItem as { required: string[]; additionalProperties: boolean };
		expect([...def.required].sort()).toEqual(["description", "key", "location"]);
		expect(def.additionalProperties).toBe(false);
	});

	it("emits location as a pattern", () => {
		const location = propertiesOf("PublishesItem").location as JsonNode;
		expect(typeof location.pattern).toBe("string");
		expect(location).not.toHaveProperty("format");
	});

	it("defines PublishesReference once and refers to it by $ref", () => {
		expect(Object.keys(emitted.$defs).filter((name) => name === "PublishesReference")).toEqual(["PublishesReference"]);
		const inlined: string[] = [];
		const refs: string[] = [];
		walk(emitted, (value, path) => {
			if (value.$ref === "#/$defs/PublishesReference") refs.push(path.join("/"));
			if (typeof value.pattern === "string" && value.pattern.includes("#publishes/") && path[0] !== "$defs") {
				inlined.push(path.join("/"));
			}
		});
		expect(refs.length).toBeGreaterThan(0);
		expect(inlined).toEqual([]);
	});

	it("marks every provides array as keyed by key", () => {
		for (const name of ["Project", "Subcomponent", "Queue"]) {
			expect(propertiesOf(name).provides?.["x-aide-key"]).toBe("key");
		}
	});

	it("marks consumes, enqueues, dequeues, deadLettersFrom and kind as unique sets", () => {
		for (const name of ["Project", "Subcomponent"]) {
			for (const field of ["consumes", "enqueues", "dequeues"]) {
				expect(propertiesOf(name)[field]?.uniqueItems).toBe(true);
			}
		}
		expect(propertiesOf("Channel").deadLettersFrom?.uniqueItems).toBe(true);
		expect(propertiesOf("Surface").kind?.uniqueItems).toBe(true);
		expect(propertiesOf("Channel").kind?.uniqueItems).toBe(true);
	});

	it("limits kind items to the closed enums", () => {
		expect((propertiesOf("Surface").kind?.items as JsonNode).enum).toEqual([
			"http",
			"websocket",
			"grpc",
			"files",
			"cli",
			"mcp",
			"other",
		]);
		expect((propertiesOf("Channel").kind?.items as JsonNode).enum).toEqual(["poll", "listen"]);
	});

	it("emits Auth as the two-branch anyOf", () => {
		const auth = emitted.$defs.Auth as { anyOf: JsonNode[] };
		expect(auth.anyOf).toHaveLength(2);
		expect(auth.anyOf[0]).toMatchObject({ type: "array", minItems: 1, maxItems: 1 });
		expect(auth.anyOf[1]).toMatchObject({ type: "array", uniqueItems: true, minItems: 1 });
		expect((auth.anyOf[1]!.items as JsonNode).enum).not.toContain("none");
	});

	it("defines ProvidesReference once and refers to it by $ref", () => {
		expect(Object.keys(emitted.$defs).filter((name) => name === "ProvidesReference")).toEqual(["ProvidesReference"]);
		const inlined: string[] = [];
		const refs: string[] = [];
		walk(emitted, (value, path) => {
			if (value.$ref === "#/$defs/ProvidesReference") refs.push(path.join("/"));
			if (typeof value.pattern === "string" && value.pattern.includes("#provides/") && path[0] !== "$defs") {
				inlined.push(path.join("/"));
			}
		});
		expect(refs.length).toBeGreaterThan(0);
		expect(inlined).toEqual([]);
	});

	it.each(["Project", "Subcomponent", "Queue"])(
		"%s emits source as a pattern, not a format",
		(name) => {
			const source = propertiesOf(name).source as JsonNode;
			expect(typeof source.pattern).toBe("string");
			expect(source).not.toHaveProperty("format");
		},
	);

	it.each([
		["Surface", "docs"],
		["Channel", "docs"],
		["Channel", "schema"],
	])("%s emits %s as a pattern", (name, field) => {
		const property = propertiesOf(name)[field] as JsonNode;
		expect(typeof property.pattern).toBe("string");
		expect(property).not.toHaveProperty("format");
	});

	it("marks the none branch of Auth as a unique set", () => {
		const auth = emitted.$defs.Auth as { anyOf: JsonNode[] };
		expect(auth.anyOf[0]?.uniqueItems).toBe(true);
	});
});

const emittedSystem = z.toJSONSchema(system) as JsonNode;

describe("every emitted array and string carries a rule a generic validator checks", () => {
	it.each([
		["component", emitted],
		["system", emittedSystem],
	])("%s root: every array is a unique set or keyed, every string is an enum, const or pattern", (_name, root) => {
		const offending: string[] = [];
		walk(root, (value, path) => {
			if (value.type === "array" && value.uniqueItems !== true && value["x-aide-key"] !== "key") {
				offending.push(`${path.join("/")}: array without uniqueItems or x-aide-key`);
			}
			if (value.type === "string" && !("enum" in value) && !("const" in value) && !("pattern" in value)) {
				offending.push(`${path.join("/")}: string without enum, const or pattern`);
			}
		});
		expect(offending).toEqual([]);
	});
});
