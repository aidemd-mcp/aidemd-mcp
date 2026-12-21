import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, readFile, readdir, realpath, symlink, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { basename, join, parse, relative } from "node:path";
import { tmpdir } from "node:os";
import state from "@/state/index.js";
import discover from "./index.js";

let tempDir: string;

beforeEach(async () => {
	tempDir = await mkdtemp(join(tmpdir(), "aide-discover-"));
});

afterEach(async () => {
	await rm(tempDir, { recursive: true, force: true });
});

describe("discover", () => {
	it("returns 'no files found' when project has no .aide files", async () => {
		await writeFile(join(tempDir, "index.ts"), "// nothing");

		const result = await discover(tempDir);

		expect(result).toContain("No .aide files found");
	});

	it("returns tree with header showing spec count", async () => {
		await writeFile(join(tempDir, "index.ts"), "export default function() {}");
		await writeFile(join(tempDir, ".aide"), "Root spec for the module");
		await mkdir(join(tempDir, "sub"), { recursive: true });
		await writeFile(join(tempDir, "sub", "research.aide"), "Research data");

		const result = await discover(tempDir);

		expect(result).toContain("2 specs found");
		expect(result).toContain("[intent]");
		expect(result).toContain("[research]");
	});

	it("answers Path not found for a missing path inside an app project", async () => {
		await writeFile(join(tempDir, ".aide"), "Root spec");

		expect(await discover(tempDir, "nope/x.aide")).toBe("Path not found: nope/x.aide");
	});

	it("shallow scan (no path) omits summaries and warnings", async () => {
		await writeFile(join(tempDir, ".aide"), "# Title\n\nSummary content here");
		await writeFile(join(tempDir, "intent.aide"), "Also intent");
		await writeFile(join(tempDir, "index.ts"), "export default function() {}");

		const result = await discover(tempDir);

		expect(result).toContain("[intent]");
		expect(result).not.toContain("Summary content here");
		expect(result).not.toContain("⚠ Warnings:");
	});

	it("deep scan (with path) includes checkbox summaries and warnings", async () => {
		await writeFile(join(tempDir, ".aide"), "---\ndescription: Root intent\n---\n");
		await writeFile(join(tempDir, "intent.aide"), "---\ndescription: Also intent\n---\n");
		await writeFile(join(tempDir, "todo.aide"), "- [x] Done\n- [ ] Not done");
		await writeFile(join(tempDir, "index.ts"), "export default function() {}");

		const result = await discover(tempDir, ".");

		expect(result).toContain("1/2 done");
		expect(result).toContain("⚠ Warnings:");
		expect(result).toContain("Both .aide and intent.aide");
	});

	it("scopes scan to subdirectory when path is provided", async () => {
		await mkdir(join(tempDir, "a"), { recursive: true });
		await mkdir(join(tempDir, "b"), { recursive: true });
		await writeFile(join(tempDir, "a", ".aide"), "A spec");
		await writeFile(join(tempDir, "b", ".aide"), "B spec");

		const result = await discover(tempDir, "a");

		expect(result).toContain("1 spec found");
	});

	it("deep scan includes ancestor chain before subtree when ancestors exist", async () => {
		// Root-level ancestor spec
		await mkdir(join(tempDir, ".aide"), { recursive: true });
		await writeFile(
			join(tempDir, ".aide", "intent.aide"),
			"---\ndescription: Root project intent\n---\n",
		);

		// Target subtree with its own spec
		await mkdir(join(tempDir, "src"), { recursive: true });
		await writeFile(join(tempDir, "src", ".aide"), "---\ndescription: Src spec\n---\n");

		const result = await discover(tempDir, "src");

		expect(result).toContain("Ancestor chain:");
		expect(result).toContain("Root project intent");

		// Ancestor chain must appear before the tree
		const ancestorIndex = result.indexOf("Ancestor chain:");
		const treeIndex = result.indexOf("src/");
		expect(ancestorIndex).toBeGreaterThanOrEqual(0);
		expect(treeIndex).toBeGreaterThanOrEqual(0);
		expect(ancestorIndex).toBeLessThan(treeIndex);
	});

	it("deep scan shows [aligned] on the ancestor line of a spec that records alignment: aligned", async () => {
		await mkdir(join(tempDir, "src", "tools"), { recursive: true });
		await writeFile(
			join(tempDir, "src", ".aide"),
			"---\ndescription: Src spec\nalignment: aligned\n---\n",
		);
		await writeFile(join(tempDir, "src", "tools", ".aide"), "---\ndescription: Tools spec\n---\n");

		const result = await discover(tempDir, "src/tools");

		expect(result).toContain("Ancestor chain:");
		expect(result).toContain("src/.aide — Src spec [aligned]");
	});

	it("deep scan with no ancestors above target omits ancestor chain section", async () => {
		// No specs above the target — only a spec inside the target
		await mkdir(join(tempDir, "sub"), { recursive: true });
		await writeFile(join(tempDir, "sub", ".aide"), "---\ndescription: Sub spec\n---\n");

		const result = await discover(tempDir, "sub");

		expect(result).not.toContain("Ancestor chain:");
	});

	it("shallow scan (no path) does not include ancestor chain", async () => {
		await mkdir(join(tempDir, ".aide"), { recursive: true });
		await writeFile(
			join(tempDir, ".aide", "intent.aide"),
			"---\ndescription: Root intent\n---\n",
		);

		const result = await discover(tempDir);

		expect(result).not.toContain("Ancestor chain:");
	});
});

describe("discover — proposed specs", () => {
	const APPROVED_WITHOUT_CODE =
		"Approved with no code yet: this folder and its subfolders hold no code (only AIDE files, Markdown and dot-files).";

	/** Writes a spec with the given frontmatter lines at the folder, creating it. */
	async function writeSpec(folder: string, frontmatter: string): Promise<void> {
		await mkdir(join(tempDir, folder), { recursive: true });
		await writeFile(join(tempDir, folder, ".aide"), `---\n${frontmatter}\n---\n`);
	}

	/** A frontmatter field long enough that the block runs past the 500-character shallow head, which still shows the approval line ahead of it. */
	const LONG_INTENT = `intent: >\n  ${"A long statement of intent. ".repeat(30)}`;

	it("tags a proposed spec in the project map", async () => {
		await writeSpec("feature", "description: Draft spec\napproval: proposed");

		const result = await discover(tempDir);

		expect(result).toContain(".aide [intent: proposed] — Draft spec");
	});

	it("tags a proposed spec in a scoped subtree", async () => {
		await writeSpec("feature", "description: Draft spec\napproval: proposed");

		const result = await discover(tempDir, "feature");

		expect(result).toContain(".aide [intent: proposed] — Draft spec");
	});

	it.each([[undefined], ["feature"]])(
		"tags a proposed spec whose frontmatter runs past 500 characters (path %s)",
		async (path) => {
			await writeSpec("feature", `description: Draft spec\napproval: proposed\n${LONG_INTENT}`);

			const result = await discover(tempDir, path);

			expect(result).toContain(".aide [intent: proposed] — Draft spec");
		},
	);

	it("reads a single-quoted description without its quotes when the frontmatter runs past 500 characters", async () => {
		await writeSpec("feature", "description: 'Draft spec: it''s quoted'\napproval: proposed\n" + LONG_INTENT);

		const result = await discover(tempDir);

		expect(result).toContain(".aide [intent: proposed] — Draft spec: it's quoted");
	});

	it("leaves an approved spec tagged [intent]", async () => {
		await writeSpec("feature", "description: Settled spec\napproval: approved");

		const result = await discover(tempDir, "feature");

		expect(result).toContain(".aide [intent] — Settled spec");
		expect(result).not.toContain("[intent: proposed]");
	});

	it("shows the proposed parent in the ancestor chain of a child, with no approval badge on an approved one", async () => {
		await writeSpec("parent", "description: Draft parent\napproval: proposed");
		await writeSpec("settled", "description: Settled parent\napproval: approved");
		await writeSpec("parent/child", "description: Child spec");
		await writeSpec("settled/child", "description: Settled child");

		const proposedChain = await discover(tempDir, "parent/child");
		const approvedChain = await discover(tempDir, "settled/child");

		expect(proposedChain).toContain("parent/.aide — Draft parent [proposed]");
		expect(approvedChain).toContain("settled/.aide — Settled parent");
		expect(approvedChain).not.toContain("[proposed]");
		expect(approvedChain).not.toContain("[approved]");
	});

	it("draws no code-less warning for a proposed spec", async () => {
		await writeSpec("feature", "description: Draft spec\napproval: proposed");

		const result = await discover(tempDir, "feature");

		expect(result).not.toContain(APPROVED_WITHOUT_CODE);
		expect(result).not.toContain("⚠ Warnings:");
	});

	it("draws the approved-with-no-code-yet message for an approved code-less spec", async () => {
		await writeSpec("feature", "description: Settled spec\napproval: approved");

		const result = await discover(tempDir, "feature");

		expect(result).toContain(APPROVED_WITHOUT_CODE);
	});
});

const SOURCE = "git@github.com:aidemd-mcp/aidemd-mcp.git";

describe("discover — system documentation projects", () => {
	const LONG_INTENT = `intent: >\n  ${"A long statement of intent. ".repeat(30)}`;

	const SYSTEM_MISPLACED =
		"  src/system.aide — A system spec belongs only at .aide/system.aide, the root of a system documentation project.";

	/** Writes a file at the relative path under the temp folder, creating its folders. */
	async function writeAt(relative: string, content: string): Promise<void> {
		const file = join(tempDir, relative);
		await mkdir(join(file, ".."), { recursive: true });
		await writeFile(file, content);
	}

	const API_TEXT = `---\n${JSON.stringify({ name: "API", role: "project", source: SOURCE, description: "Takes card payments.", consumes: [], provides: [] }, null, 2)}\n---\n`;

	/** Writes a system project: .aide/system.aide plus one component spec at component/api. */
	async function writeSystemProject(overrides: { extra?: string } = {}): Promise<string> {
		const system = `---\nkey: payments\nname: payments\ndescription: Payments system\n${overrides.extra ?? "intent: Take payments"}\n---\n\n## Strategy\n\n- The api takes each payment and answers at once.\n`;
		await writeAt(".aide/system.aide", system);
		await writeAt("component/api/component.aide", API_TEXT);
		return system;
	}

	it("shows every file under its label with its exact text, a long frontmatter whole", async () => {
		const system = await writeSystemProject({ extra: LONG_INTENT });

		const result = await discover(tempDir);

		expect(result).toContain(`system project — 2 files`);
		expect(result).toContain(`=== system · .aide/system.aide ===\n${system}`);
		expect(result).toContain(`=== api · component/api/component.aide ===\n${API_TEXT}`);
		expect(result).toContain(LONG_INTENT);
	});

	it("shows only .aide/system.aide for the path .aide", async () => {
		await writeSystemProject();

		const result = await discover(tempDir, ".aide");

		expect(result).toContain("— 1 file");
		expect(result).toContain("=== system · .aide/system.aide ===");
		expect(result).not.toContain("component/api/component.aide");
	});

	it("shows a component's folder only for that path", async () => {
		await writeSystemProject();

		const result = await discover(tempDir, "component/api");

		expect(result).toContain("— 1 file");
		expect(result).toContain("=== api · component/api/component.aide ===");
		expect(result).not.toContain(".aide/system.aide");
	});

	it("shows a system spec as written, with no status tag added", async () => {
		const system = "---\ndescription: Payments system\napproval: proposed\n---\n";
		await writeAt(".aide/system.aide", system);

		const result = await discover(tempDir);

		expect(result).toContain(`=== system · .aide/system.aide ===\n${system}`);
		expect(result).not.toContain("[system]");
		expect(result).not.toContain("[intent: proposed]");
	});

	it("answers Path not found for a missing component path", async () => {
		await writeSystemProject();

		expect(await discover(tempDir, "component/zzz")).toBe("Path not found: component/zzz");
	});

	it("names no broken file for a correct system project", async () => {
		await writeSystemProject();

		const result = await discover(tempDir);

		expect(result).not.toContain("Broken");
	});

	it("names a component spec outside the component folder chain as broken, and does not show it as a file", async () => {
		await writeSystemProject();
		await writeAt("component/api/extra/component.aide", "---\ndescription: Stray component\n---\n");

		const result = await discover(tempDir);

		expect(result).toContain("Broken (1):");
		expect(result).toContain(
			"  component/api/extra/component.aide — A component spec belongs in the component folder chain: component/<name>/component.aide, nesting as component/<name>/component/<name>/component.aide.",
		);
		expect(result).toContain("— 2 files");
		expect(result).not.toContain("· component/api/extra/component.aide ===");
	});

	it("warns about a system spec outside .aide/system.aide in an app project", async () => {
		await writeAt("src/.aide", "---\ndescription: Src spec\n---\n");
		await writeAt("src/system.aide", "---\ndescription: Stray system\n---\n");
		await writeAt("src/index.ts", "export default function() {}");

		const result = await discover(tempDir, "src");

		expect(result).toContain("⚠ Warnings:");
		expect(result).toContain(SYSTEM_MISPLACED);
	});
});

describe("discover — folders outside the project", () => {
	let outsideDir: string;
	let siblingDir: string;

	beforeEach(async () => {
		outsideDir = await realpath(await mkdtemp(join(tmpdir(), "aide-discover-outside-")));
		siblingDir = `${outsideDir}-other`;
		await mkdir(siblingDir, { recursive: true });
		await writeFile(join(siblingDir, ".aide"), "---\ndescription: SECRET spec\n---\n");
		state.set("readAccess.allowed", { [outsideDir]: { label: "Suite", reason: "system-root" } });
	});

	afterEach(async () => {
		state.set("readAccess.allowed", {});
		await rm(outsideDir, { recursive: true, force: true });
		await rm(siblingDir, { recursive: true, force: true });
	});

	/** Writes a file at the relative path under the outside folder, creating its folders. */
	async function writeOutside(relative: string, content: string): Promise<void> {
		const file = join(outsideDir, relative);
		await mkdir(join(file, ".."), { recursive: true });
		await writeFile(file, content);
	}

	const NOT_ALLOWED = (path: string) =>
		`Not allowed: ${path} is outside this project, and no folder this session allowed holds it. If the work needs it, allow its folder with aide_allow_path_read first.`;

	const SYSTEM_TEXT = "---\nkey: suite\nname: Suite\ndescription: The suite\nintent: Run the suite\n---\n\n## Strategy\n\n- The api hands each job to the worker.\n";
	const piece = (role: string, name: string) =>
		`---\n${JSON.stringify({ name, role, source: SOURCE, description: `The ${name}.`, consumes: [], provides: [] }, null, 2)}\n---\n`;
	const API_TEXT = piece("project", "api");
	const WORKER_TEXT = piece("subcomponent", "worker");

	async function writeOutsideSystem(): Promise<void> {
		await writeOutside(".aide/system.aide", SYSTEM_TEXT);
		await writeOutside("component/api/component.aide", API_TEXT);
		await writeOutside("component/api/component/worker/component.aide", WORKER_TEXT);
	}

	it("maps an allowed outside app project read-only, with its subtree and its own ancestor chain", async () => {
		await writeOutside(".aide/intent.aide", "---\ndescription: Outside root intent\n---\n");
		await writeOutside("src/.aide", "---\ndescription: Outside src spec\n---\n");
		const base = basename(outsideDir);

		const result = await discover(tempDir, outsideDir);

		expect(result.startsWith(`${base} project — read-only, allowed as Suite — `)).toBe(true);
		expect(result).toContain("Outside root intent");
		expect(result).toContain("Outside src spec");
		expect(result).not.toContain("SECRET");
	});

	it("opens a path deep inside an allowed outside app with the chain from that project's root", async () => {
		await writeOutside("proj/.aide/intent.aide", "---\ndescription: Proj root intent\n---\n");
		await writeOutside("proj/src/.aide", "---\ndescription: Proj src spec\n---\n");
		await writeOutside("proj/src/deep/.aide", "---\ndescription: Proj deep spec\n---\n");

		const result = await discover(tempDir, join(outsideDir, "proj", "src", "deep"));

		expect(result.startsWith("proj project — read-only, allowed as Suite — 1 spec found")).toBe(true);
		expect(result).toContain("Ancestor chain:");
		expect(result).toContain("Proj root intent");
		expect(result).toContain("Proj src spec");
		expect(result).toContain("Proj deep spec");
	});

	it("refuses an absolute outside path no allowed folder holds", async () => {
		state.set("readAccess.allowed", {});

		const result = await discover(tempDir, outsideDir);

		expect(result).toBe(NOT_ALLOWED(outsideDir));
	});

	it("refuses a relative path that climbs out of the project when nothing is allowed", async () => {
		state.set("readAccess.allowed", {});
		const climb = relative(tempDir, outsideDir);

		const result = await discover(tempDir, climb);

		expect(result).toBe(NOT_ALLOWED(climb));
	});

	it("refuses a sibling folder that only shares the allowed folder's name prefix", async () => {
		const result = await discover(tempDir, siblingDir);

		expect(result).toBe(NOT_ALLOWED(siblingDir));
		expect(result).not.toContain("SECRET");
	});

	it("answers Path not found for a missing path inside an allowed folder, even under a missing folder", async () => {
		const missing = join(outsideDir, "nothing-here");
		const deeper = join(outsideDir, "no-such", "a.aide");

		expect(await discover(tempDir, missing)).toBe(`Path not found: ${missing}`);
		expect(await discover(tempDir, deeper)).toBe(`Path not found: ${deeper}`);
	});

	it("refuses a missing path no allowed folder holds, as it refuses an existing one", async () => {
		const climb = relative(tempDir, join(siblingDir, "no-such", "a.aide"));
		const paths = [join(siblingDir, "nope.aide"), join(siblingDir, "no-such", "a.aide"), climb];

		for (const path of paths) {
			expect(await discover(tempDir, path)).toBe(NOT_ALLOWED(path));
		}
	});

	it("refuses a file under a root folder that does not exist", async () => {
		const path = join(parse(tmpdir()).root, `aide-no-such-${randomUUID()}`, "a.aide");

		expect(await discover(tempDir, path)).toBe(NOT_ALLOWED(path));
	});

	it.skipIf(process.platform !== "win32")("refuses a file on a drive that does not exist", async () => {
		const letter = [..."ZYXWVUTSRQPONMLKJIHGFED"].find((l) => !existsSync(`${l}:\\`));
		const path = `${letter}:\\nonexistent-aide\\a.aide`;

		expect(await discover(tempDir, path)).toBe(NOT_ALLOWED(path));
	});

	it("refuses an existing and a missing path below a link that leaves the allowed folder", async () => {
		await writeFile(join(siblingDir, "real.aide"), "---\ndescription: SECRET real\n---\n");
		await symlink(siblingDir, join(outsideDir, "escape"), process.platform === "win32" ? "junction" : "dir");
		const existing = join(outsideDir, "escape", "real.aide");
		const missing = join(outsideDir, "escape", "nope.aide");

		expect(await discover(tempDir, existing)).toBe(NOT_ALLOWED(existing));
		expect(await discover(tempDir, missing)).toBe(NOT_ALLOWED(missing));
	});

	it("shows an allowed outside system project's files as written, under their labels", async () => {
		await writeOutsideSystem();

		const result = await discover(tempDir, outsideDir);

		expect(result.startsWith(`${basename(outsideDir)} system project — read-only, allowed as Suite — 3 files`)).toBe(true);
		expect(result).toContain(`=== system · .aide/system.aide ===\n${SYSTEM_TEXT}`);
		expect(result).toContain(`=== api · component/api/component.aide ===\n${API_TEXT}`);
		expect(result).toContain(`=== api/worker · component/api/component/worker/component.aide ===\n${WORKER_TEXT}`);
	});

	it("shows only one component's folder for a path inside an allowed outside system project", async () => {
		await writeOutsideSystem();

		const result = await discover(tempDir, join(outsideDir, "component", "api", "component", "worker"));

		expect(result).toContain("system project — read-only, allowed as Suite — 1 file");
		expect(result).toContain("=== api/worker · component/api/component/worker/component.aide ===");
		expect(result).not.toContain(".aide/system.aide ===");
		expect(result).not.toContain("· component/api/component.aide ===");
	});

	it("names a broken file of an allowed outside system project under Broken", async () => {
		await writeOutsideSystem();
		await writeOutside("component/api/extra/component.aide", "---\ndescription: Stray\n---\n");

		const result = await discover(tempDir, outsideDir);

		expect(result).toContain("Broken (1):");
		expect(result).toContain("  component/api/extra/component.aide — ");
	});

	it("leaves the outside folder's files byte-identical", async () => {
		await writeOutsideSystem();
		const files = [".aide/system.aide", "component/api/component.aide", "component/api/component/worker/component.aide"];
		const before = await Promise.all(files.map((file) => readFile(join(outsideDir, file))));

		await discover(tempDir, outsideDir);
		await discover(tempDir, join(outsideDir, "component", "api"));

		const after = await Promise.all(files.map((file) => readFile(join(outsideDir, file))));
		expect(after).toEqual(before);
		expect((await readdir(outsideDir)).sort()).toEqual([".aide", "component"]);
	});
});
