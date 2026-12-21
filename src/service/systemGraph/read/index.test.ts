import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServiceError from "@/error/index.js";
import { channelPort, componentNode, edge, publishesPort, surfacePort, system as systemSchema } from "@/schemas/systemGraph/index.js";
import type { Reading } from "@/types/systemGraph/read/index.js";
import read from "./index.js";

const failure = vi.hoisted(() => ({ error: null as Error | null, unreadable: new Set<string>(), refused: new Map<string, Error>() }));

// A real refusal differs per machine, so the folders named in `failure.refused` answer as refused listings
// and every other folder is listed from the real disk. One case below also refuses a folder for real.
vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...actual,
		readdir: (...args: Parameters<typeof actual.readdir>) => {
			const error = failure.refused.get(String(args[0]));
			return error ? Promise.reject(error) : (actual.readdir as (...all: unknown[]) => unknown)(...args);
		},
	};
});

vi.mock("@/util/classify/index.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/util/classify/index.js")>();
	return {
		...actual,
		readProjectType: (...args: Parameters<typeof actual.readProjectType>) =>
			failure.error ? Promise.reject(failure.error) : actual.readProjectType(...args),
	};
});

// The disk cannot be made to refuse one file the same way on every machine, so the one file named in
// `failure.unreadable` answers as a refused read; every other file is read from the real folder.
vi.mock("./readText/index.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./readText/index.js")>();
	return {
		...actual,
		default: (args: Parameters<typeof actual.default>[0]) =>
			failure.unreadable.has(args.path) ? Promise.resolve({ path: args.path, unreadable: "EACCES" }) : actual.default(args),
	};
});

type Fields = Record<string, unknown>;

const SYSTEM_FILE = ".aide/system.aide";
const SOURCE = "git@github.com:aidemd-mcp/aidemd-mcp.git";

/** A file's text: the frontmatter written as a flow mapping between `---` lines, which is YAML. */
function text(frontmatter: Fields, body = ""): string {
	return `---\n${JSON.stringify(frontmatter, null, 2)}\n---\n${body}`;
}

/** The file of a component: each key of its key path sits in a `component` folder. */
const chain = (keyPath: string) => `component/${keyPath.split("/").join("/component/")}/component.aide`;

const surface = (key: string, kind: string, auth = "none") => ({
	key,
	type: "surface",
	description: `The ${key} surface.`,
	kind: [kind],
	auth: [auth],
});

const channel = (key: string, deadLettersFrom: string[] = []) => ({
	key,
	type: "channel",
	description: `The ${key} channel.`,
	kind: ["listen"],
	auth: ["basic"],
	schema: `https://example.com/${key}.json`,
	...(deadLettersFrom.length > 0 ? { deadLettersFrom } : {}),
});

/** A project or a subcomponent: consumes and provides, each empty unless given. */
const piece = (role: "project" | "subcomponent", name: string, extra: Fields = {}): Fields => ({
	name,
	role,
	source: SOURCE,
	description: `${name}.`,
	consumes: [],
	provides: [],
	...extra,
});

const queue = (name: string, provides: Fields[]): Fields => ({ name, role: "queue", source: SOURCE, description: `${name}.`, provides });

/** A whole project as the doc describes it: the system's frontmatter and Strategy, and every component by key path. */
type World = { system: Fields; strategy: string[]; components: Record<string, Fields> };

const CONTRACT = {
	key: "system-specification-graph-contract",
	description: "The system specification graph: the definitions and JSON Schemas of system.aide and component.aide.",
	location: "npm:@aidemd-mcp/system-specification-graph-contract",
};

/** The aidemd-suite shape of the doc, plus brain-md: four edges to surfaces and the contract package the dashboard installs. */
function suite(): World {
	return {
		system: {
			key: "aidemd-suite",
			name: "AIDE suite",
			description: "The AIDE suite of products.",
			intent: "Keep specs honest from the first line to the shipped code.",
		},
		strategy: [
			"aidemd-mcp writes each session record to its `session-records` and sends the bridge a `notice` after each write; the bridge reads `session-records` and pushes the changed state to `supervisor-api`; AIDE never waits on the bridge, and the bridge's own scan catches a lost notice.",
		],
		components: {
			"aidemd-cloud": piece("project", "AIDE Cloud"),
			"aidemd-cloud/api": piece("subcomponent", "Cloud API", { provides: [surface("cloud-api", "http", "bearer")] }),
			"aidemd-mcp": piece("project", "AIDE MCP Server", {
				consumes: ["aidemd-supervisor/bridge#provides/notice", "brain-md#provides/brain-tools"],
				provides: [surface("session-records", "files", "local-user"), surface("tools", "mcp")],
				publishes: [CONTRACT],
			}),
			"aidemd-supervisor": piece("project", "AIDE Supervisor"),
			"aidemd-supervisor/api": piece("subcomponent", "Supervisor API", { provides: [surface("supervisor-api", "http", "api-key")] }),
			"aidemd-supervisor/bridge": piece("subcomponent", "Bridge", {
				consumes: ["aidemd-mcp#provides/session-records", "aidemd-supervisor/api#provides/supervisor-api"],
				provides: [surface("notice", "http", "local-user")],
			}),
			"aidemd-supervisor/cli": piece("subcomponent", "Supervisor CLI", {
				consumes: ["aidemd-supervisor/api#provides/supervisor-api"],
				provides: [surface("supervisor-cli", "cli", "local-user")],
			}),
			"aidemd-supervisor/dashboard": piece("subcomponent", "Dashboard", {
				consumes: ["aidemd-supervisor/api#provides/supervisor-api"],
				installs: ["aidemd-mcp#publishes/system-specification-graph-contract"],
			}),
			"brain-md": piece("project", "Brain MD", { provides: [surface("brain-tools", "mcp")] }),
		},
	};
}

/** The audits system of the doc: web, a worker API that enqueues, a worker that dequeues, and the queue between them. */
function audits(): World {
	return {
		system: {
			key: "audits",
			name: "Audits",
			description: "Audits the websites of local service businesses and scores them as leads.",
			intent:
				"A user requests an audit of a business's website and gets back its findings and a lead score. The audit runs in the background, so a slow crawl never blocks the website, and a job is never lost or run twice to any effect.",
		},
		strategy: [
			"`audits/web` calls `audits/worker-api`'s `enqueue-jobs` to request an audit; worker-api enqueues `audits/rabbitmq#provides/audit-website`; `audits/worker` dequeues it, crawls the site and writes the findings to the audits database, which only the worker writes and web reads. A job can arrive twice, so the worker skips a site whose audit is already complete; a job it rejects goes to `audit-website-dead`, and nothing retries it on its own.",
			"`audits/web` calls `enqueue-jobs` to rescore leads; worker-api enqueues `audits/rabbitmq#provides/score-leads`; the worker dequeues it and writes each lead's score to the audits database. Scoring a lead twice gives the same score, so a repeated job does no harm; a late one only delays the score web shows; a lost one leaves the old score until the next rescore.",
		],
		components: {
			audits: piece("project", "Audits"),
			"audits/rabbitmq": queue("Audit Job Channels", [
				channel("audit-website"),
				channel("audit-website-dead", ["audits/rabbitmq#provides/audit-website"]),
				channel("score-leads"),
			]),
			"audits/web": piece("subcomponent", "Web", { consumes: ["audits/worker-api#provides/enqueue-jobs"] }),
			"audits/worker": piece("subcomponent", "Audit Worker", {
				dequeues: ["audits/rabbitmq#provides/audit-website", "audits/rabbitmq#provides/score-leads"],
			}),
			"audits/worker-api": piece("subcomponent", "Worker API", {
				provides: [surface("enqueue-jobs", "http", "api-key")],
				enqueues: ["audits/rabbitmq#provides/audit-website", "audits/rabbitmq#provides/score-leads"],
			}),
		},
	};
}

/** Every file of a world, keyed by project-relative path. */
function files(world: World): Record<string, string> {
	const bullets = world.strategy.map((sequence) => `- ${sequence}`).join("\n");
	return {
		[SYSTEM_FILE]: text(world.system, `\n## Strategy\n\n${bullets}\n`),
		...Object.fromEntries(Object.entries(world.components).map(([keyPath, fields]) => [chain(keyPath), text(fields)])),
	};
}

let root: string;
/** Folders a test denied listing on for real, so the afterEach gives the rights back before it removes the project. */
const denied: string[] = [];

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "system-read-"));
	failure.error = null;
	failure.unreadable.clear();
	failure.refused.clear();
});

afterEach(async () => {
	failure.unreadable.clear();
	failure.refused.clear();
	try {
		for (const folder of denied.splice(0)) execFileSync("icacls", [folder, "/remove:d", "*S-1-1-0"], { stdio: "ignore" });
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

async function build(project: Record<string, string>): Promise<void> {
	for (const [path, content] of Object.entries(project)) {
		await mkdir(join(root, path, ".."), { recursive: true });
		await writeFile(join(root, path), content);
	}
}

/** Reads the project and checks every readable node, port and edge against its public schema. */
async function readReading(): Promise<Reading> {
	const { data, error } = await read({ root });
	expect(error).toBeUndefined();
	expect(data).toBeDefined();
	const { graph } = data!;

	if (!("broken" in graph.system)) expect(systemSchema.safeParse(withoutStrategy(graph.system)).success).toBe(true);
	for (const node of graph.nodes) if (!("broken" in node)) expect(componentNode.safeParse(node).success, node.keyPath).toBe(true);
	for (const port of graph.ports) {
		const schema = "type" in port ? (port.type === "surface" ? surfacePort : channelPort) : publishesPort;
		expect(schema.safeParse(port).success, `${port.node}#${port.key}`).toBe(true);
	}
	for (const found of graph.edges) expect(edge.safeParse(found).success, `${found.source} ${found.relation} ${found.target}`).toBe(true);
	return data!;
}

function withoutStrategy<Value extends { strategy: string[] }>(value: Value): Omit<Value, "strategy"> {
	const { strategy: _strategy, ...rest } = value;
	return rest;
}

/** The nodes a world must produce: each component's fields under its key path, sorted by key path. */
function nodesOf(world: World): unknown[] {
	return Object.keys(world.components)
		.sort()
		.map((keyPath) => ({ keyPath, ...world.components[keyPath] }));
}

/** Every file under the project with its bytes, keyed by project-relative path. */
async function snapshot(): Promise<Record<string, string>> {
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	const found = entries.filter((entry) => entry.isFile());
	const pairs = await Promise.all(
		found.map(async (entry) => {
			const full = join(entry.parentPath, entry.name);
			return [full.slice(root.length + 1).replaceAll("\\", "/"), await readFile(full, "utf8")] as const;
		}),
	);
	return Object.fromEntries(pairs.sort(([a], [b]) => (a < b ? -1 : 1)));
}

describe("read", () => {
	it("reads the aidemd-suite shape with no issues, its exact nodes, ports and edges", async () => {
		const world = suite();
		await build(files(world));
		const { graph, issues } = await readReading();

		expect(issues).toEqual([]);
		expect(graph.system).toEqual({ ...world.system, strategy: world.strategy });
		expect(graph.nodes).toEqual(nodesOf(world));
		expect(graph.ports).toEqual([
			{ node: "aidemd-cloud/api", ...surface("cloud-api", "http", "bearer") },
			{ node: "aidemd-mcp", ...surface("session-records", "files", "local-user") },
			{ node: "aidemd-mcp", ...surface("tools", "mcp") },
			{ node: "aidemd-mcp", ...CONTRACT },
			{ node: "aidemd-supervisor/api", ...surface("supervisor-api", "http", "api-key") },
			{ node: "aidemd-supervisor/bridge", ...surface("notice", "http", "local-user") },
			{ node: "aidemd-supervisor/cli", ...surface("supervisor-cli", "cli", "local-user") },
			{ node: "brain-md", ...surface("brain-tools", "mcp") },
		]);
		expect(graph.edges).toEqual([
			{ source: "aidemd-mcp", target: "aidemd-supervisor/bridge#provides/notice", relation: "consumes" },
			{ source: "aidemd-mcp", target: "brain-md#provides/brain-tools", relation: "consumes" },
			{ source: "aidemd-supervisor/bridge", target: "aidemd-mcp#provides/session-records", relation: "consumes" },
			{ source: "aidemd-supervisor/bridge", target: "aidemd-supervisor/api#provides/supervisor-api", relation: "consumes" },
			{ source: "aidemd-supervisor/cli", target: "aidemd-supervisor/api#provides/supervisor-api", relation: "consumes" },
			{ source: "aidemd-supervisor/dashboard", target: "aidemd-supervisor/api#provides/supervisor-api", relation: "consumes" },
			{ source: "aidemd-supervisor/dashboard", target: "aidemd-mcp#publishes/system-specification-graph-contract", relation: "installs" },
		]);
	});

	it("returns the files it read, as they are on disk, each with its key path", async () => {
		const world = audits();
		const project = files(world);
		await build(project);
		const { files: listed } = await readReading();

		const expected = Object.entries(project)
			.map(([path, content]) => ({ path, text: content, keyPath: path === SYSTEM_FILE ? null : Object.keys(world.components).find((keyPath) => chain(keyPath) === path)! }))
			.sort((a, b) => (a.path === SYSTEM_FILE ? -1 : b.path === SYSTEM_FILE ? 1 : a.path < b.path ? -1 : 1));
		expect(listed).toEqual(expected);
		expect(listed[0]).toEqual({ path: SYSTEM_FILE, text: project[SYSTEM_FILE], keyPath: null });
		expect(listed.map((file) => file.keyPath)).toEqual([null, "audits", "audits/rabbitmq", "audits/web", "audits/worker-api", "audits/worker"]);
	});

	it("reads the audits system with no issues, its exact nodes, ports and edges, and its two sequences", async () => {
		const world = audits();
		await build(files(world));
		const { graph, issues } = await readReading();

		expect(issues).toEqual([]);
		expect(graph.system).toEqual({ ...world.system, strategy: world.strategy });
		expect(graph.system).toHaveProperty("strategy", expect.arrayContaining([expect.stringContaining("audit-website-dead"), expect.stringContaining("rescore leads")]));
		expect(graph.nodes).toEqual(nodesOf(world));
		expect(graph.ports).toEqual([
			{ node: "audits/rabbitmq", ...channel("audit-website") },
			{ node: "audits/rabbitmq", ...channel("audit-website-dead", ["audits/rabbitmq#provides/audit-website"]) },
			{ node: "audits/rabbitmq", ...channel("score-leads") },
			{ node: "audits/worker-api", ...surface("enqueue-jobs", "http", "api-key") },
		]);
		expect(graph.edges).toEqual([
			{ source: "audits/web", target: "audits/worker-api#provides/enqueue-jobs", relation: "consumes" },
			{ source: "audits/worker", target: "audits/rabbitmq#provides/audit-website", relation: "dequeues" },
			{ source: "audits/worker", target: "audits/rabbitmq#provides/score-leads", relation: "dequeues" },
			{ source: "audits/worker-api", target: "audits/rabbitmq#provides/audit-website", relation: "enqueues" },
			{ source: "audits/worker-api", target: "audits/rabbitmq#provides/score-leads", relation: "enqueues" },
		]);
	});

	it("reports an unreadable component file as one issue and keeps its node, as broken", async () => {
		const world = suite();
		await build(files(world));
		failure.unreadable.add(chain("aidemd-cloud/api"));
		const { graph, issues } = await readReading();

		expect(issues).toEqual([
			{
				kind: "broken-rule",
				rule: "unreadable-file",
				file: chain("aidemd-cloud/api"),
				component: "aidemd-cloud/api",
				message: "The file could not be read (EACCES).",
			},
		]);
		expect(graph.nodes).toHaveLength(9);
		expect(graph.nodes).toContainEqual({ keyPath: "aidemd-cloud/api", broken: true });
		expect(graph.ports.some((port) => port.node === "aidemd-cloud/api")).toBe(false);
		expect(graph.edges).toHaveLength(7);
	});

	it("reports a misplaced component file and a misplaced system file, and leaves both out of the graph", async () => {
		const world = suite();
		await build({
			...files(world),
			"stray/component.aide": text(piece("subcomponent", "Stray")),
			"docs/system.aide": text(world.system, "\n## Strategy\n\n- one\n"),
		});
		const { graph, issues } = await readReading();

		expect(issues.map(({ kind, rule, file }) => ({ kind, rule, file }))).toEqual([
			{ kind: "broken-rule", rule: "misplaced-file", file: "docs/system.aide" },
			{ kind: "broken-rule", rule: "misplaced-file", file: "stray/component.aide" },
		]);
		expect(issues.every((issue) => issue.message !== "")).toBe(true);
		expect(graph.nodes).toEqual(nodesOf(world));
		expect(graph.system).toEqual({ ...world.system, strategy: world.strategy });
	});

	describe("a folder that could not be listed", () => {
		const refusal = (code: string) => Object.assign(new Error(`${code}: refused`), { code });

		/** A project with a, a/b and a/c: three components, one folder to refuse. */
		const threeComponents = (): World => ({
			system: suite().system,
			strategy: suite().strategy,
			components: {
				a: piece("project", "A"),
				"a/b": piece("subcomponent", "B"),
				"a/c": piece("subcomponent", "C"),
			},
		});

		const unlisted = (file: string, code: string) => ({
			kind: "broken-rule",
			rule: "unreadable-folder",
			file,
			message: `The folder ${file} could not be listed (${code}), so nothing in it was read.`,
		});

		it("answers the components it could read and one issue for the refused folder", async () => {
			await build(files(threeComponents()));
			failure.refused.set(join(root, chain("a/b").replace("/component.aide", "")), refusal("EACCES"));
			const { graph, issues } = await readReading();

			expect(graph.nodes.map((node) => node.keyPath)).toEqual(["a", "a/c"]);
			expect(issues).toEqual([unlisted("component/a/component/b", "EACCES")]);
		});

		it("answers an empty graph and one issue when the component folder is refused", async () => {
			await build(files(threeComponents()));
			failure.refused.set(join(root, "component"), refusal("EPERM"));
			const { graph, issues } = await readReading();

			expect(graph.nodes).toEqual([]);
			expect(graph.ports).toEqual([]);
			expect(graph.edges).toEqual([]);
			expect(issues).toEqual([unlisted("component", "EPERM")]);
		});

		it("answers UNEXPECTED with the original error as its cause when the root cannot be listed", async () => {
			await build(files(threeComponents()));
			const error = refusal("EACCES");
			failure.refused.set(root, error);
			const result = await read({ root });

			expect(result.data).toBeUndefined();
			expect(result.error?.code).toBe("UNEXPECTED");
			expect(result.error?.cause).toBe(error);
		});

		it.skipIf(process.platform !== "win32")("answers the same for a folder the disk really refuses (list rights denied)", async () => {
			await build(files(threeComponents()));
			const folder = join(root, "component", "a", "component", "b");
			execFileSync("icacls", [folder, "/deny", "*S-1-1-0:(RD,X)"], { stdio: "ignore" });
			denied.push(folder);
			const { graph, issues } = await readReading();

			expect(graph.nodes.map((node) => node.keyPath)).toEqual(["a", "a/c"]);
			expect(issues).toHaveLength(1);
			expect(issues[0]).toMatchObject({ kind: "broken-rule", rule: "unreadable-folder", file: "component/a/component/b" });
		});

		it("reads a component named build with a child, and resolves a reference to the child", async () => {
			const world = threeComponents();
			world.components = {
				a: piece("project", "A"),
				"a/build": piece("subcomponent", "Build"),
				"a/build/child": piece("subcomponent", "Child", { provides: [surface("child-api", "http")] }),
				"a/c": piece("subcomponent", "C", { consumes: ["a/build/child#provides/child-api"] }),
			};
			await build(files(world));
			const { graph, issues } = await readReading();

			expect(issues).toEqual([]);
			expect(graph.nodes.map((node) => node.keyPath)).toEqual(["a", "a/build", "a/build/child", "a/c"]);
			expect(graph.edges).toEqual([{ source: "a/c", target: "a/build/child#provides/child-api", relation: "consumes" }]);
		});
	});

	it("returns NOT_A_SYSTEM_PROJECT, with the root as context, for a folder with no system.aide", async () => {
		await build({ "src/index.ts": "export {};\n" });
		const { data, error } = await read({ root });

		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.systemGraph.NOT_A_SYSTEM_PROJECT.code);
		expect(error?.context).toEqual({ root });
	});

	it("returns NOT_A_SYSTEM_PROJECT for a root that does not exist and for a root that is a file", async () => {
		await build({ "a-file.txt": "text" });

		for (const missing of [join(root, "nowhere"), join(root, "a-file.txt")]) {
			const { data, error } = await read({ root: missing });

			expect(data).toBeUndefined();
			expect(error?.code).toBe(ServiceError.error.systemGraph.NOT_A_SYSTEM_PROJECT.code);
			expect(error?.context).toEqual({ root: missing });
		}
	});

	it("returns UNEXPECTED, keeping the thrown error as cause, when readProjectType fails, and does not throw", async () => {
		await build(files(suite()));
		const boom = new Error("disk gone");
		failure.error = boom;
		const result = await read({ root });

		expect(result.data).toBeUndefined();
		expect(result.error?.code).toBe("UNEXPECTED");
		expect(result.error?.cause).toBe(boom);
	});

	it("leaves every file's bytes unchanged after a read that found issues", async () => {
		const world = suite();
		world.components["brain-md"] = piece("project", "Brain MD", { consumes: ["aidemd-cloud/api#provides/missing"] });
		world.components["Brain_MD"] = piece("project", "Bad folder name", { source: "../x" });
		await build({ ...files(world), "stray/component.aide": text(piece("subcomponent", "Stray")) });

		const before = await snapshot();
		const { issues } = await readReading();
		expect(issues.length).toBeGreaterThan(3);
		expect(await snapshot()).toEqual(before);
	});

	it("reads the same project identically twice, its issues sorted by file", async () => {
		const world = audits();
		world.components["audits/web"] = piece("subcomponent", "Web", { consumes: ["audits/worker-api#provides/nothing"] });
		world.components["audits/worker"] = piece("subcomponent", "Audit Worker", { source: "../x" });
		await build({ ...files(world), "stray/component.aide": text(piece("subcomponent", "Stray")) });

		const first = await readReading();
		const second = await readReading();
		const names = first.issues.map((issue) => issue.file);

		expect(names.length).toBeGreaterThanOrEqual(3);
		expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
		expect(second).toEqual(first);
	});
});
