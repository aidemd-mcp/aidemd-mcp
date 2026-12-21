import { describe, expect, it } from "vitest";
import { channelPort, componentNode, edge, publishesPort, surfacePort, system as systemSchema } from "@/schemas/systemGraph/index.js";
import type { Issue, MisplacedFile, SourceFile, UnreadableFolder } from "@/types/systemGraph/read/index.js";
import buildReading from "./index.js";

/** Everything `buildReading` takes, with the components keyed by their file so a case can replace or remove one. */
type Parts = { system: SourceFile; components: Record<string, SourceFile>; misplaced: MisplacedFile[]; unreadableFolders: UnreadableFolder[] };

const systemPath = ".aide/system.aide";
const SYSTEM_LINES = ["---", "key: app", "name: The app", "description: An app", "intent: Work", "---"];
const STRATEGY = "\n## Strategy\n\n- app/web calls app\n";

const SURFACE = ["  - key: http", "    type: surface", "    kind: [http]", "    description: A surface.", "    auth: [none]"];

function channel(key: string, deadLettersFrom: string[] = []): string[] {
	return [
		`  - key: ${key}`,
		"    type: channel",
		"    kind: [poll]",
		"    description: A channel.",
		"    auth: [none]",
		"    schema: https://example.com/schema.json",
		...(deadLettersFrom.length > 0 ? [`    deadLettersFrom: [${deadLettersFrom.join(", ")}]`] : []),
	];
}

const PACKAGE = ["publishes:", "  - key: contract", "    description: A package.", "    location: npm:@owner/contract"];

/** The file of a component: each key of its key path sits in a `component` folder. */
function pathOf(keyPath: string): string {
	return `component/${keyPath.split("/").join("/component/")}/component.aide`;
}

function text(lines: string[], body = ""): string {
	return `---\n${lines.join("\n")}\n---\n${body}`;
}

function make(keyPath: string, lines: string[], body = ""): SourceFile {
	return { path: pathOf(keyPath), text: text(lines, body) };
}

const SOURCE = 'source: "git@github.com:owner/repo.git"';

function projectLines({ extra = [], provides = SURFACE }: { extra?: string[]; provides?: string[] } = {}): string[] {
	return ["name: The app", "role: project", SOURCE, "description: The app.", "consumes: []", "provides:", ...provides, ...extra];
}

function subLines(extra: string[] = []): string[] {
	return ["name: A component", "role: subcomponent", SOURCE, "description: A component.", "consumes: []", "provides: []", ...extra];
}

function queueLines(channels: string[][]): string[] {
	return ["name: The queue", "role: queue", SOURCE, "description: A queue.", "provides:", ...channels.flat()];
}

const jobs = (key: string) => `app/jobs#provides/${key}`;

type WebOptions = { source?: string; consumes?: string[]; enqueues?: string[]; installs?: string[]; provides?: string[]; role?: string };

/** The web component's lines: by default it consumes the app's surface, enqueues the work channel and installs the contract. */
function webLines({
	source = SOURCE,
	consumes = ["app#provides/http"],
	enqueues = [jobs("work")],
	installs = ["app#publishes/contract"],
	provides = [],
	role = "subcomponent",
}: WebOptions = {}): string[] {
	return [
		"name: A component",
		`role: ${role}`,
		source,
		"description: A component.",
		`consumes: [${consumes.join(", ")}]`,
		...(provides.length > 0 ? ["provides:", ...provides] : ["provides: []"]),
		...(enqueues.length > 0 ? [`enqueues: [${enqueues.join(", ")}]`] : []),
		...(installs.length > 0 ? [`installs: [${installs.join(", ")}]`] : []),
	];
}

const web = (options: WebOptions = {}, body = "") => make("app/web", webLines(options), body);

/** A system that reports nothing: a project, a web and a worker component, and a queue with one channel they use. */
function cleanWorld(): Parts {
	const components = [
		make("app", projectLines({ extra: PACKAGE })),
		make("app/web", webLines()),
		make("app/worker", subLines(["dequeues: [app/jobs#provides/work]"])),
		make("app/jobs", queueLines([channel("work")])),
	];
	return {
		system: { path: systemPath, text: SYSTEM_LINES.join("\n") + STRATEGY },
		components: Object.fromEntries(components.map((file) => [file.path, file])),
		misplaced: [],
		unreadableFolders: [],
	};
}

function put(parts: Parts, file: SourceFile): Parts {
	return { ...parts, components: { ...parts.components, [file.path]: file } };
}

function read(parts: Parts) {
	return buildReading({ system: parts.system, components: Object.values(parts.components), misplaced: parts.misplaced, unreadableFolders: parts.unreadableFolders });
}

function ofRule(parts: Parts, rule: Issue["rule"]): Issue | undefined {
	return read(parts).issues.find((issue) => issue.rule === rule);
}

const webFile = pathOf("app/web");
const jobsFile = pathOf("app/jobs");
/** The queue with a second channel nothing uses. */
const IDLE = make("app/jobs", queueLines([channel("work"), channel("idle")]));

/** One project per rule: how it differs from the clean world, and the exact issue it must produce. */
const CASES: Record<Issue["rule"], { change: (clean: Parts) => Parts; expected: Record<string, unknown> }> = {
	"unreadable-file": {
		change: (clean) => put(clean, { path: webFile, unreadable: "EACCES" }),
		expected: { kind: "broken-rule", rule: "unreadable-file", file: webFile, component: "app/web", message: "The file could not be read (EACCES)." },
	},
	"unreadable-folder": {
		change: (clean) => ({ ...clean, unreadableFolders: [{ path: "component/other", code: "EACCES" }] }),
		expected: {
			kind: "broken-rule",
			rule: "unreadable-folder",
			file: "component/other",
			message: "The folder component/other could not be listed (EACCES), so nothing in it was read.",
		},
	},
	"no-frontmatter": {
		change: (clean) => put(clean, { path: webFile, text: "Nothing but words.\n" }),
		expected: {
			kind: "broken-rule",
			rule: "no-frontmatter",
			file: webFile,
			component: "app/web",
			message: "The file has no frontmatter block between --- lines.",
		},
	},
	"invalid-yaml": {
		change: (clean) => put(clean, { path: webFile, text: "---\nname: [unclosed\n---\n" }),
		expected: {
			kind: "broken-rule",
			rule: "invalid-yaml",
			file: webFile,
			component: "app/web",
			message: expect.stringMatching(/^The frontmatter is not (valid YAML: |a mapping of fields\.)/),
		},
	},
	"invalid-field": {
		change: (clean) => put(clean, web({ source: "source: nowhere" })),
		expected: { kind: "broken-rule", rule: "invalid-field", file: webFile, component: "app/web", field: "source", message: expect.any(String) },
	},
	"component-body": {
		change: (clean) => put(clean, web({}, "Some words.\n")),
		expected: {
			kind: "broken-rule",
			rule: "component-body",
			file: webFile,
			component: "app/web",
			message: "A component file is frontmatter only; this one has a body.",
		},
	},
	"missing-strategy": {
		change: (clean) => ({ ...clean, system: { path: systemPath, text: SYSTEM_LINES.join("\n") + "\n" } }),
		expected: { kind: "broken-rule", rule: "missing-strategy", file: systemPath, message: "The system file has no ## Strategy section." },
	},
	"extra-section": {
		change: (clean) => ({ ...clean, system: { path: systemPath, text: SYSTEM_LINES.join("\n") + STRATEGY + "\n## Notes\n\nWords.\n" } }),
		expected: {
			kind: "broken-rule",
			rule: "extra-section",
			file: systemPath,
			message: "The system file's body is a ## Strategy and nothing else; it also holds ## Notes.",
		},
	},
	"misplaced-file": {
		change: (clean) => ({ ...clean, misplaced: [{ path: "src/component.aide", type: "component", message: "A component file sits outside component folders." }] }),
		expected: { kind: "broken-rule", rule: "misplaced-file", file: "src/component.aide", message: "A component file sits outside component folders." },
	},
	"invalid-folder-key": {
		change: (clean) => put(clean, make("Bad_Key", projectLines())),
		expected: {
			kind: "broken-rule",
			rule: "invalid-folder-key",
			file: pathOf("Bad_Key"),
			component: "Bad_Key",
			message: expect.stringMatching(/^Component folder Bad_Key .+\.$/),
		},
	},
	"missing-component-file": {
		change: (clean) => put(clean, make("app/ghost/deep", subLines())),
		expected: {
			kind: "broken-rule",
			rule: "missing-component-file",
			file: pathOf("app/ghost"),
			component: "app/ghost",
			message: "app/ghost is on another component's path but has no component.aide.",
		},
	},
	"nested-project": {
		change: (clean) => put(clean, web({ role: "project" })),
		expected: {
			kind: "broken-rule",
			rule: "nested-project",
			file: webFile,
			component: "app/web",
			message: "app/web is a project, and projects sit only at the top level.",
		},
	},
	"outside-project": {
		change: (clean) => put(clean, make("other", subLines())),
		expected: {
			kind: "broken-rule",
			rule: "outside-project",
			file: pathOf("other"),
			component: "other",
			message: "other is a subcomponent, and only projects sit at the top level.",
		},
	},
	"under-queue": {
		change: (clean) => put(clean, make("app/jobs/inner", subLines())),
		expected: {
			kind: "broken-rule",
			rule: "under-queue",
			file: pathOf("app/jobs/inner"),
			component: "app/jobs/inner",
			message: "app/jobs/inner sits under the queue app/jobs, and nothing sits under a queue.",
		},
	},
	"reference-to-missing-component": {
		change: (clean) => put(clean, web({ consumes: ["nowhere#provides/http"] })),
		expected: {
			kind: "broken-rule",
			rule: "reference-to-missing-component",
			file: webFile,
			component: "app/web",
			field: "consumes",
			reference: "nowhere#provides/http",
			message: "app/web's consumes names nowhere#provides/http, but there is no component nowhere.",
		},
	},
	"reference-to-missing-item": {
		change: (clean) => put(clean, web({ consumes: ["app#provides/nope"] })),
		expected: {
			kind: "broken-rule",
			rule: "reference-to-missing-item",
			file: webFile,
			component: "app/web",
			field: "consumes",
			reference: "app#provides/nope",
			message: "app/web's consumes names app#provides/nope, but app provides no such item.",
		},
	},
	"reference-to-wrong-type": {
		change: (clean) => put(clean, web({ consumes: [jobs("work")] })),
		expected: {
			kind: "broken-rule",
			rule: "reference-to-wrong-type",
			file: webFile,
			component: "app/web",
			field: "consumes",
			reference: jobs("work"),
			message: `app/web's consumes names ${jobs("work")}, which is a channel; it needs a surface.`,
		},
	},
	"reference-to-own-item": {
		change: (clean) => put(clean, web({ consumes: ["app/web#provides/http"], provides: SURFACE })),
		expected: {
			kind: "broken-rule",
			rule: "reference-to-own-item",
			file: webFile,
			component: "app/web",
			field: "consumes",
			reference: "app/web#provides/http",
			message: "app/web's consumes names its own item app/web#provides/http; it lists only what other components offer.",
		},
	},
	"dead-letters-from-itself": {
		change: (clean) => put(clean, make("app/jobs", queueLines([channel("work"), channel("dead", [jobs("dead")])]))),
		expected: {
			kind: "broken-rule",
			rule: "dead-letters-from-itself",
			file: jobsFile,
			component: "app/jobs",
			item: jobs("dead"),
			message: `${jobs("dead")} names itself in deadLettersFrom.`,
		},
	},
	"dead-lettered-twice": {
		change: (clean) => put(clean, make("app/jobs", queueLines([channel("work"), channel("a", [jobs("work")]), channel("b", [jobs("work")])]))),
		expected: {
			kind: "broken-rule",
			rule: "dead-lettered-twice",
			file: jobsFile,
			component: "app/jobs",
			item: jobs("a"),
			reference: jobs("work"),
			message: `${jobs("a")} takes dead letters from ${jobs("work")}, and so does ${jobs("b")}.`,
		},
	},
	"dead-letter-loop": {
		change: (clean) => put(clean, make("app/jobs", queueLines([channel("work"), channel("a", [jobs("b")]), channel("b", [jobs("a")])]))),
		expected: {
			kind: "broken-rule",
			rule: "dead-letter-loop",
			file: jobsFile,
			component: "app/jobs",
			item: jobs("a"),
			reference: jobs("b"),
			message: `${jobs("a")} takes dead letters from ${jobs("b")}, whose deadLettersFrom leads back to ${jobs("a")}.`,
		},
	},
	"channel-never-enqueued": {
		change: (clean) => put(clean, IDLE),
		expected: {
			kind: "suspect",
			rule: "channel-never-enqueued",
			file: jobsFile,
			component: "app/jobs",
			item: jobs("idle"),
			message: `Nothing enqueues ${jobs("idle")}.`,
		},
	},
	"channel-never-dequeued": {
		change: (clean) => put(put(clean, make("app/jobs", queueLines([channel("work"), channel("stuck")]))), web({ enqueues: [jobs("work"), jobs("stuck")] })),
		expected: {
			kind: "suspect",
			rule: "channel-never-dequeued",
			file: jobsFile,
			component: "app/jobs",
			item: jobs("stuck"),
			message: `${jobs("stuck")} is enqueued, but nothing dequeues it.`,
		},
	},
	"package-never-installed": {
		change: (clean) => put(clean, web({ installs: [] })),
		expected: {
			kind: "suspect",
			rule: "package-never-installed",
			file: pathOf("app"),
			component: "app",
			item: "app#publishes/contract",
			message: "Nothing installs app#publishes/contract.",
		},
	},
};

describe("buildReading", () => {
	it("reports nothing for the clean world", () => {
		const { graph, issues } = read(cleanWorld());

		expect(issues).toEqual([]);
		expect(graph.nodes.map((node) => node.keyPath)).toEqual(["app", "app/jobs", "app/web", "app/worker"]);
		expect(graph.edges).toHaveLength(4);
	});

	describe("one project per rule", () => {
		it.each(Object.entries(CASES))("%s", (rule, { change, expected }) => {
			const issue = ofRule(change(cleanWorld()), rule as Issue["rule"]);

			expect(issue).toEqual(expected);
		});
	});

	describe("only the cause is reported", () => {
		const brokenSource = web({ source: "source: nowhere", provides: SURFACE });

		function withFiveConsumers(parts: Parts): Parts {
			const consumer = (key: string) => make(`app/${key}`, subLines().map((line) => (line === "consumes: []" ? "consumes: [app/web#provides/http]" : line)));
			return ["a", "b", "c", "d", "e"].reduce((all, key) => put(all, consumer(key)), parts);
		}

		it("gives exactly one issue for one broken file with five references to it", () => {
			const parts = put(withFiveConsumers(cleanWorld()), brokenSource);

			const { issues } = read(parts);

			expect(issues.map((issue) => issue.rule)).toEqual(["invalid-field"]);
		});

		it("gives one issue when two channels name an item of a queue with a bad source", () => {
			const brokenQueue = make("app/bq", queueLines([channel("x")]).map((line) => (line === SOURCE ? "source: nowhere" : line)));
			const jobsQueue = make("app/jobs", queueLines([channel("work"), channel("n1", ["app/bq#provides/x"]), channel("n2", ["app/bq#provides/x"])]));

			const { issues } = read(put(put(cleanWorld(), brokenQueue), jobsQueue));

			expect(issues.map((issue) => issue.rule)).toEqual(["invalid-field"]);
		});

		it("still reports a suspect item when a bad source elsewhere cannot hold the missing half", () => {
			const parts = put(put(cleanWorld(), web({ source: "source: nowhere" })), IDLE);

			expect(read(parts).issues.map((issue) => issue.rule)).toEqual(["channel-never-enqueued", "invalid-field"]);
		});

		it("holds a suspect item back when the broken file's YAML does not parse", () => {
			const parts = put(put(cleanWorld(), { path: webFile, text: "---\nname: [unclosed\n---\n" }), IDLE);

			expect(read(parts).issues.map((issue) => issue.rule)).toEqual(["invalid-yaml"]);
		});

		it("holds a suspect item back for a missing component file", () => {
			const parts = put(put(cleanWorld(), make("app/ghost/deep", subLines())), IDLE);

			expect(read(parts).issues.map((issue) => issue.rule)).toEqual(["missing-component-file"]);
		});

		it("holds a suspect item back for a misplaced component file", () => {
			const parts = put(cleanWorld(), IDLE);
			const misplaced: MisplacedFile = { path: "src/component.aide", type: "component", message: "Out of place." };

			expect(read({ ...parts, misplaced: [misplaced] }).issues.map((issue) => issue.rule)).toEqual(["misplaced-file"]);
		});

		it("does not hold a suspect item back for a misplaced system file", () => {
			const parts = put(cleanWorld(), IDLE);
			const misplaced: MisplacedFile = { path: "src/system.aide", type: "system", message: "Out of place." };

			expect(read({ ...parts, misplaced: [misplaced] }).issues.map((issue) => issue.rule)).toEqual(["channel-never-enqueued", "misplaced-file"]);
		});
	});

	describe("a folder that could not be listed", () => {
		const folder: UnreadableFolder = { path: pathOf("app/ghost").replace("/component.aide", ""), code: "EACCES" };

		it("reports one unreadable-folder issue for each folder, sorted with the others by file", () => {
			const other: UnreadableFolder = { path: "component/app/component/aaa", code: "EPERM" };
			const parts = { ...cleanWorld(), unreadableFolders: [folder, other] };

			expect(read(parts).issues).toEqual([
				{ kind: "broken-rule", rule: "unreadable-folder", file: other.path, message: `The folder ${other.path} could not be listed (EPERM), so nothing in it was read.` },
				{ kind: "broken-rule", rule: "unreadable-folder", file: folder.path, message: `The folder ${folder.path} could not be listed (EACCES), so nothing in it was read.` },
			]);
		});

		it("holds a suspect item back, because it may hold the file that closes the half", () => {
			const parts = { ...put(cleanWorld(), IDLE), unreadableFolders: [folder] };

			expect(read(parts).issues.map((issue) => issue.rule)).toEqual(["unreadable-folder"]);
		});

		it("does not report a reference to a component whose file would sit in the folder, at any depth", () => {
			const parts = {
				...put(cleanWorld(), web({ consumes: ["app#provides/http", "app/ghost#provides/http", "app/ghost/deep#provides/http"] })),
				unreadableFolders: [folder],
			};

			expect(read(parts).issues.map((issue) => issue.rule)).toEqual(["unreadable-folder"]);
		});

		it("still reports a reference to a component beside the folder, comparing whole folder names", () => {
			const parts = {
				...put(cleanWorld(), web({ consumes: ["app#provides/http", "app/ghostly#provides/http"] })),
				unreadableFolders: [folder],
			};

			const { issues } = read(parts);

			expect(issues.map((issue) => issue.rule)).toEqual(["unreadable-folder", "reference-to-missing-component"]);
			expect(issues[1]).toMatchObject({ component: "app/web", reference: "app/ghostly#provides/http" });
		});
	});

	describe("the graph", () => {
		function twoApis(): Parts {
			const parts = cleanWorld();
			const withHttp = (extra: string[] = []) => subLines(extra).map((line) => (line === "provides: []" ? ["provides:", ...SURFACE].join("\n") : line));
			return [
				make("alpha", projectLines()),
				make("beta", projectLines()),
				make("alpha/api", withHttp()),
				make("beta/api", withHttp()),
				make("alpha/web", subLines().map((line) => (line === "consumes: []" ? "consumes: [alpha/api#provides/http]" : line))),
			].reduce(put, { ...parts, components: {} });
		}

		it("keeps two components named api under different parents apart, with their ports and edges", () => {
			const { graph } = read(twoApis());

			expect(graph.nodes.map((node) => node.keyPath)).toEqual(["alpha", "alpha/api", "alpha/web", "beta", "beta/api"]);
			expect(graph.ports.map((item) => `${item.node}/${item.key}`)).toEqual(["alpha/http", "alpha/api/http", "beta/http", "beta/api/http"]);
			expect(graph.edges).toEqual([{ source: "alpha/web", target: "alpha/api#provides/http", relation: "consumes" }]);
		});

		it("gives equal results for the same input twice and for the files in another order", () => {
			const parts = twoApis();
			const files = Object.values(parts.components);
			const first = buildReading({ system: parts.system, components: files, misplaced: [], unreadableFolders: [] });

			expect(buildReading({ system: parts.system, components: files, misplaced: [], unreadableFolders: [] })).toEqual(first);
			expect(buildReading({ system: parts.system, components: [...files].reverse(), misplaced: [], unreadableFolders: [] })).toEqual(first);
		});

		it("gives issues in an order that does not depend on the input order", () => {
			const parts = put(put(cleanWorld(), make("app/ghost/deep", subLines())), make("other", subLines()));
			const misplaced: MisplacedFile[] = [
				{ path: "b/component.aide", type: "component", message: "One." },
				{ path: "a/component.aide", type: "component", message: "Two." },
			];
			const files = Object.values(parts.components);
			const first = buildReading({ system: parts.system, components: files, misplaced, unreadableFolders: [] });

			expect(buildReading({ system: parts.system, components: [...files].reverse(), misplaced: [...misplaced].reverse(), unreadableFolders: [] })).toEqual(first);
			expect(first.issues.map((issue) => issue.file)).toEqual([...first.issues.map((issue) => issue.file)].sort());
		});

		it("does not change its input", () => {
			const parts = put(cleanWorld(), make("app/ghost/deep", subLines()));
			const components = Object.values(parts.components);
			const misplaced: MisplacedFile[] = [{ path: "src/component.aide", type: "component", message: "Out of place." }];
			const unreadableFolders: UnreadableFolder[] = [{ path: "component/b", code: "EACCES" }, { path: "component/a", code: "EPERM" }];
			const before = structuredClone({ system: parts.system, components, misplaced, unreadableFolders });

			buildReading({ system: parts.system, components, misplaced, unreadableFolders });

			expect({ system: parts.system, components, misplaced, unreadableFolders }).toEqual(before);
		});

		it("gives every readable node, port and edge exactly its public schema", () => {
			const { graph } = read(cleanWorld());

			expect(graph.nodes.length).toBeGreaterThan(0);
			expect(graph.ports.length).toBeGreaterThan(0);
			expect(graph.edges.length).toBeGreaterThan(0);
			for (const node of graph.nodes) expect(componentNode.safeParse(node).success).toBe(true);
			for (const item of graph.ports) {
				const schema = "type" in item ? (item.type === "surface" ? surfacePort : channelPort) : publishesPort;
				expect(schema.safeParse(item).success).toBe(true);
			}
			for (const item of graph.edges) expect(edge.safeParse(item).success).toBe(true);
			const { strategy, ...fields } = graph.system as { strategy: string[] };
			expect(strategy).toEqual(["app/web calls app"]);
			expect(systemSchema.safeParse(fields).success).toBe(true);
		});
	});

	describe("the files it read", () => {
		/** The paths of a reading's files, with each one's key path. */
		const placed = (parts: Parts) => read(parts).files.map((file) => [file.path, file.keyPath]);

		it("lists the system file first, with no key path and its text byte for byte", () => {
			const crlf = SYSTEM_LINES.join("\r\n") + STRATEGY.replace(/\n/g, "\r\n") + "trailing   \r\n";
			const parts = { ...cleanWorld(), system: { path: systemPath, text: crlf } };
			const [first] = read(parts).files;

			expect(first).toEqual({ path: systemPath, text: crlf, keyPath: null });
		});

		it("lists the components in path order whatever order they came in, a component before its parts", () => {
			const parts: Parts = { ...cleanWorld(), components: {} };
			const deep = make("a/b", subLines());
			const top = make("a", projectLines());
			const files = [deep, top];
			const forward = buildReading({ system: parts.system, components: files, misplaced: [], unreadableFolders: [] }).files;
			const reversed = buildReading({ system: parts.system, components: [...files].reverse(), misplaced: [], unreadableFolders: [] }).files;

			expect(forward.map((file) => [file.path, file.keyPath])).toEqual([
				[systemPath, null],
				["component/a/component.aide", "a"],
				["component/a/component/b/component.aide", "a/b"],
			]);
			expect(reversed).toEqual(forward);
		});

		it("keeps each component's text exactly as given", () => {
			const parts = cleanWorld();
			const given = Object.values(parts.components);
			const listed = read(parts).files.filter((file) => file.keyPath !== null);

			for (const source of given) expect(listed).toContainEqual({ ...source, keyPath: expect.any(String) });
		});

		it("keeps an unreadable component's error code and its key path", () => {
			const unreadable: SourceFile = { path: pathOf("app/web"), unreadable: "EACCES" };
			const files = read(put(cleanWorld(), unreadable)).files;

			expect(files).toContainEqual({ path: pathOf("app/web"), unreadable: "EACCES", keyPath: "app/web" });
		});

		it("lists a broken component with its text", () => {
			const brokenFile: SourceFile = { path: pathOf("app/web"), text: "not frontmatter" };
			const files = read(put(cleanWorld(), brokenFile)).files;

			expect(files).toContainEqual({ path: pathOf("app/web"), text: "not frontmatter", keyPath: "app/web" });
		});

		it("does not list a misplaced file or an unreadable folder", () => {
			const parts = { ...cleanWorld(), misplaced: [{ path: "src/component.aide", type: "component" as const, message: "Out of place." }], unreadableFolders: [{ path: "component/x", code: "EACCES" }] };

			expect(placed(parts).map(([path]) => path)).toEqual([systemPath, ...placed(cleanWorld()).slice(1).map(([path]) => path)]);
			expect(read(parts).files.some((file) => file.path === "src/component.aide")).toBe(false);
		});
	});
});
