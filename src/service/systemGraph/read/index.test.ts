import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ServiceError from "@/error/index.js";
import { componentGraphSchema } from "@/schemas/systemGraph/legacy/index.js";
import type { ComponentGraph, Fault } from "@/types/systemGraph/legacy/index.js";
import read from "./index.js";

const failure = vi.hoisted(() => ({ error: null as Error | null }));

vi.mock("@/util/classify/index.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/util/classify/index.js")>();
	return {
		...actual,
		readProjectType: (...args: Parameters<typeof actual.readProjectType>) =>
			failure.error ? Promise.reject(failure.error) : actual.readProjectType(...args),
	};
});

type Surface = { name: string; kind?: string };
type Page = { consumes?: string[]; provides?: Surface[]; source?: string };

const SYSTEM = [
	"---",
	"scope: Everything in the suite",
	"approval: approved",
	"name: aidemd-suite",
	"description: The AIDE suite of products",
	"intent: Keep specs honest from the first line to the shipped code",
	"---",
	"",
	"## Strategy",
	"",
	"- aidemd-mcp asks aidemd-supervisor/bridge for a notice",
	"- the bridge answers aidemd-mcp",
	"",
].join("\n");

/** One component page: the aidemd-mcp page shape, frontmatter only. */
function page({ consumes = [], provides = [], source = "git@github.com:aidemd-mcp/aidemd-mcp.git" }: Page = {}): string {
	const surfaces = provides.map(
		({ name, kind = "http" }) =>
			`  - name: ${name}\n    kind: ${kind}\n    description: The ${name} surface.\n    auth: [none]\n`,
	);
	return [
		"---",
		`source: ${source}`,
		"description: One component of the suite.",
		`consumes: [${consumes.join(", ")}]`,
		surfaces.length ? `provides:\n${surfaces.join("")}---\n` : "provides: []\n---\n",
	].join("\n");
}

const chain = (path: string) => `component/${path.split("/").join("/component/")}/component.aide`;

/** The aidemd-suite shape: a system and its components, every consume resolving. */
function suite(): Record<string, string> {
	return {
		".aide/system.aide": SYSTEM,
		[chain("aidemd-mcp")]: page({
			consumes: ["aidemd-supervisor/bridge/surface/notice"],
			provides: [{ name: "tools", kind: "mcp" }],
		}),
		[chain("aidemd-supervisor")]: page({ provides: [{ name: "console" }] }),
		[chain("aidemd-supervisor/api")]: page({ provides: [{ name: "supervisor-api" }] }),
		[chain("aidemd-supervisor/bridge")]: page({ provides: [{ name: "notice" }] }),
		[chain("aidemd-supervisor/cli")]: page({
			consumes: ["aidemd-supervisor/api/surface/supervisor-api"],
			provides: [{ name: "supervisor-cli", kind: "cli" }],
		}),
		[chain("aidemd-supervisor/dashboard")]: page({
			consumes: ["aidemd-supervisor/api/surface/supervisor-api"],
			provides: [{ name: "dashboard-ui" }],
		}),
		[chain("aidemd-cloud")]: page({ provides: [{ name: "cloud" }] }),
		[chain("aidemd-cloud/api")]: page({ provides: [{ name: "cloud-api" }] }),
		[chain("brain-md")]: page({
			consumes: ["aidemd-cloud/api/surface/cloud-api"],
			provides: [{ name: "brain-files", kind: "files" }],
		}),
	};
}

let root: string;
const seen: Fault[] = [];

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "system-read-"));
	failure.error = null;
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

async function build(files: Record<string, string>): Promise<void> {
	for (const [path, content] of Object.entries(files)) {
		await mkdir(join(root, path, ".."), { recursive: true });
		await writeFile(join(root, path), content);
	}
}

/** Reads the project and checks the graph against the published graph shape, faulty projects included. */
async function readGraph(): Promise<ComponentGraph> {
	const { data, error } = await read({ root });
	expect(error).toBeUndefined();
	expect(data).toBeDefined();
	const parsed = componentGraphSchema.safeParse(data);
	expect(parsed.success, parsed.success ? "" : parsed.error.message).toBe(true);
	seen.push(...data!.faults);
	return data!;
}

/** Every file under the project with its bytes, keyed by project-relative path. */
async function snapshot(): Promise<Record<string, string>> {
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	const files = entries.filter((entry) => entry.isFile());
	const pairs = await Promise.all(
		files.map(async (entry) => {
			const full = join(entry.parentPath, entry.name);
			return [full.slice(root.length + 1).replaceAll("\\", "/"), await readFile(full, "utf8")] as const;
		}),
	);
	return Object.fromEntries(pairs.sort(([a], [b]) => (a < b ? -1 : 1)));
}

describe("read", () => {
	it("reads the full suite with no faults and every consume resolved", async () => {
		await build(suite());
		const graph = await readGraph();

		expect(graph.faults).toEqual([]);
		expect(graph.components.map((component) => component.path)).toEqual([
			"aidemd-cloud",
			"aidemd-cloud/api",
			"aidemd-mcp",
			"aidemd-supervisor",
			"aidemd-supervisor/api",
			"aidemd-supervisor/bridge",
			"aidemd-supervisor/cli",
			"aidemd-supervisor/dashboard",
			"brain-md",
		]);
		const bridge = graph.components.find((component) => component.path === "aidemd-supervisor/bridge");
		expect(bridge).toMatchObject({
			parent: "aidemd-supervisor",
			file: chain("aidemd-supervisor/bridge"),
		});
		expect(bridge?.page?.provides[0]?.name).toBe("notice");
		expect(graph.components.find((component) => component.path === "aidemd-mcp")?.parent).toBeNull();

		expect(graph.system?.file).toBe(".aide/system.aide");
		expect(graph.system?.document).toMatchObject({
			name: "aidemd-suite",
			description: "The AIDE suite of products",
			intent: "Keep specs honest from the first line to the shipped code",
		});
		expect(graph.system?.interactionSequences).toEqual([
			"aidemd-mcp asks aidemd-supervisor/bridge for a notice",
			"the bridge answers aidemd-mcp",
		]);

		expect(graph.consumes).toHaveLength(4);
		expect(graph.consumes.every((consume) => consume.resolution === "resolved")).toBe(true);
		expect(graph.consumes).toContainEqual({
			consumer: "aidemd-mcp",
			reference: "aidemd-supervisor/bridge/surface/notice",
			provider: "aidemd-supervisor/bridge",
			surface: "notice",
			resolution: "resolved",
		});
	});

	it("keeps two components named api under different parents apart", async () => {
		await build(suite());
		const graph = await readGraph();
		const apis = graph.components.filter((component) => component.path.endsWith("/api"));

		expect(apis.map((component) => component.path)).toEqual(["aidemd-cloud/api", "aidemd-supervisor/api"]);
		expect(apis.map((component) => component.page?.provides[0]?.name)).toEqual(["cloud-api", "supervisor-api"]);
		expect(graph.consumes.find((consume) => consume.consumer === "brain-md")?.provider).toBe("aidemd-cloud/api");
	});

	it("names a bad kind by file and field and still reads every other component", async () => {
		const files = suite();
		files[chain("aidemd-cloud/api")] = page({ provides: [{ name: "cloud-api", kind: "carrier-pigeon" }] });
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toHaveLength(1);
		expect(graph.faults).toContainEqual(
			expect.objectContaining({
				file: chain("aidemd-cloud/api"),
				rule: "invalid-field",
				field: "provides.0.kind",
				component: "aidemd-cloud/api",
			}),
		);
		expect(graph.components).toHaveLength(9);
		expect(graph.components.find((component) => component.path === "aidemd-cloud/api")?.page).toBeNull();
		expect(graph.components.filter((component) => component.page !== null)).toHaveLength(8);
		expect(graph.consumes.find((consume) => consume.consumer === "brain-md")?.resolution).toBe("provider-invalid");
	});

	it("reports a dangling consumes reference and keeps its edge as unresolved", async () => {
		const files = suite();
		files[chain("brain-md")] = page({ consumes: ["aidemd-cloud/api/surface/missing"] });
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([
			expect.objectContaining({
				file: chain("brain-md"),
				rule: "unresolved-consume",
				component: "brain-md",
				surface: "aidemd-cloud/api/surface/missing",
			}),
		]);
		expect(graph.consumes).toContainEqual({
			consumer: "brain-md",
			reference: "aidemd-cloud/api/surface/missing",
			provider: "aidemd-cloud/api",
			surface: "missing",
			resolution: "unresolved",
		});
	});

	it("faults a component body", async () => {
		const files = suite();
		files[chain("brain-md")] = `${page({ provides: [{ name: "brain-files", kind: "files" }] })}\nSome prose.\n`;
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([expect.objectContaining({ file: chain("brain-md"), rule: "component-body" })]);
		expect(graph.components.find((component) => component.path === "brain-md")?.page).not.toBeNull();
	});

	it("faults a system file with no Strategy", async () => {
		const files = suite();
		files[".aide/system.aide"] = SYSTEM.split("## Strategy")[0]!;
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([
			expect.objectContaining({ file: ".aide/system.aide", rule: "missing-strategy" }),
		]);
		expect(graph.system?.document).not.toBeNull();
	});

	it("faults a system file with a ## Notes section", async () => {
		const files = suite();
		files[".aide/system.aide"] = `${SYSTEM}\n## Notes\n\nSomething else.\n`;
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([expect.objectContaining({ file: ".aide/system.aide", rule: "extra-section" })]);
		expect(graph.system?.interactionSequences).toHaveLength(2);
	});

	it("faults a misplaced component.aide and leaves it out of components", async () => {
		const files = suite();
		files["stray/component.aide"] = page();
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([expect.objectContaining({ file: "stray/component.aide", rule: "misplaced-file" })]);
		expect(graph.components).toHaveLength(9);
		expect(graph.components.some((component) => component.file === "stray/component.aide")).toBe(false);
	});

	it("faults a local-folder source", async () => {
		const files = suite();
		files[chain("brain-md")] = page({ source: "../brain-md", provides: [{ name: "brain-files", kind: "files" }] });
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([
			expect.objectContaining({ file: chain("brain-md"), rule: "invalid-field", field: "source", component: "brain-md" }),
		]);
	});

	it("faults a component folder whose name breaks the rule and keeps the path as written", async () => {
		const files = suite();
		files[chain("Brain_MD")] = page();
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([
			expect.objectContaining({ file: chain("Brain_MD"), rule: "invalid-folder-name", component: "Brain_MD" }),
		]);
		expect(graph.components.some((component) => component.path === "Brain_MD")).toBe(true);
	});

	it("faults a component whose parent folder has no component.aide and still lists the child", async () => {
		const files = suite();
		files[chain("ghost/child")] = page();
		await build(files);
		const graph = await readGraph();

		expect(graph.faults).toEqual([
			expect.objectContaining({ file: chain("ghost/child"), rule: "missing-parent", component: "ghost/child" }),
		]);
		expect(graph.components.find((component) => component.path === "ghost/child")?.parent).toBe("ghost");
	});

	it("returns NOT_A_SYSTEM_PROJECT, with the root as context, for a folder with no system.aide", async () => {
		await build({ "src/index.ts": "export {};\n" });
		const { data, error } = await read({ root });

		expect(data).toBeUndefined();
		expect(error?.code).toBe(ServiceError.error.systemGraph.NOT_A_SYSTEM_PROJECT.code);
		expect(error?.context).toEqual({ root });
	});

	it("returns UNEXPECTED, keeping the thrown error as cause, when readProjectType fails, and does not throw", async () => {
		await build(suite());
		const boom = new Error("disk gone");
		failure.error = boom;
		const result = await read({ root });

		expect(result.data).toBeUndefined();
		expect(result.error?.code).toBe("UNEXPECTED");
		expect(result.error?.cause).toBe(boom);
	});

	it("leaves every file's bytes unchanged after a read that found faults", async () => {
		const files = suite();
		files[chain("brain-md")] = `${page({ consumes: ["aidemd-cloud/api/surface/missing"] })}\nProse.\n`;
		files[chain("Brain_MD")] = page({ source: "../x" });
		files["stray/component.aide"] = page();
		files[".aide/system.aide"] = `${SYSTEM}\n## Notes\n\nx\n`;
		await build(files);

		const before = await snapshot();
		const graph = await readGraph();
		expect(graph.faults.length).toBeGreaterThan(3);
		expect(await snapshot()).toEqual(before);
	});

	it("sorts faults by file and reads the same project identically twice", async () => {
		const files = suite();
		files[chain("brain-md")] = page({ consumes: ["aidemd-cloud/api/surface/missing"] });
		files[chain("aidemd-cloud")] = `${page({ provides: [{ name: "cloud" }] })}\nProse.\n`;
		files["stray/component.aide"] = page();
		files[".aide/system.aide"] = `${SYSTEM}\n## Notes\n\nx\n`;
		await build(files);

		const first = await readGraph();
		const second = await readGraph();
		const names = first.faults.map((fault) => fault.file);

		expect(names.length).toBeGreaterThanOrEqual(4);
		expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
		expect(second).toEqual(first);
	});

	it("gives each fault only the optional fields its rule allows (field, surface, component)", async () => {
		const files = suite();
		files[chain("aidemd-cloud/api")] = page({ provides: [{ name: "cloud-api", kind: "carrier-pigeon" }] });
		files[chain("brain-md")] = `${page({ consumes: ["aidemd-cloud/api/surface/missing", "nowhere/surface/x"] })}\nProse.\n`;
		files[chain("Brain_MD")] = page();
		files[chain("ghost/child")] = page({ source: "../x" });
		files["stray/component.aide"] = page();
		files[".aide/system.aide"] = `${SYSTEM}\n## Notes\n\nx\n`;
		await build(files);
		const graph = await readGraph();

		const rules = new Set(graph.faults.map((fault) => fault.rule));
		for (const rule of [
			"invalid-field",
			"unresolved-consume",
			"component-body",
			"extra-section",
			"misplaced-file",
			"invalid-folder-name",
			"missing-parent",
		]) {
			expect(rules.has(rule as Fault["rule"]), rule).toBe(true);
		}
		expectOptionalFields(graph.faults);
	});

	it("keeps the optional-field rule across every fault any test above produced", () => {
		expect(seen.length).toBeGreaterThan(0);
		expectOptionalFields(seen);
	});
});

/** Brief #17: `field` only on invalid-field, `surface` only on unresolved-consume, `component` on every fault about one. */
function expectOptionalFields(faults: Fault[]): void {
	const aboutAComponent = new Set<Fault["rule"]>([
		"unreadable",
		"no-frontmatter",
		"frontmatter-syntax",
		"invalid-field",
		"component-body",
		"invalid-folder-name",
		"missing-parent",
		"unresolved-consume",
	]);
	for (const fault of faults) {
		const isComponentFile = fault.file.endsWith("component.aide");
		if (fault.field !== undefined) expect(fault.rule).toBe("invalid-field");
		if (fault.surface !== undefined) expect(fault.rule).toBe("unresolved-consume");
		if (fault.rule === "unresolved-consume") expect(fault.surface).toBeDefined();
		if (isComponentFile && aboutAComponent.has(fault.rule)) {
			expect(fault.component, `${fault.rule} component`).toBeDefined();
		}
		if (!isComponentFile) expect(fault.component).toBeUndefined();
	}
}
