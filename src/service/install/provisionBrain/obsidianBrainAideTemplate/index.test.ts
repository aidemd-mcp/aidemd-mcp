import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse as parseYaml } from "yaml";
import brainContract from "@/service/brainContract/index.js";
import parseBrainAide, { parseBrainAideFromString, interpolateArgs } from "@/service/parseBrainAide/index.js";
import type { BrainAideConfig } from "@/types/index.js";
import { MCPVAULT_COMMAND, MCPVAULT_PACKAGE, MCPVAULT_VERSION } from "./index.js";
import researchRubricSeed from "./researchSeed/rubric/index.js";
import researchTemplateSeed from "./researchSeed/template/index.js";

// ---------------------------------------------------------------------------
// Module-scope mock for node:os — each test that needs platform branching
// sets the return value before importing the template.
// ---------------------------------------------------------------------------

vi.mock("node:os", async (importOriginal) => {
	const original = await importOriginal<typeof import("node:os")>();
	return {
		...original,
		platform: vi.fn(() => original.platform()),
	};
});

// ---------------------------------------------------------------------------
// Lifecycle: temp directory for round-trip tests
// ---------------------------------------------------------------------------

let tempDir: string;

beforeEach(async () => {
	tempDir = await mkdtemp(join(tmpdir(), "aide-obsidian-template-"));
});

afterEach(async () => {
	await rm(tempDir, { recursive: true, force: true });
	vi.resetModules();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getTemplate(mockedPlatform?: "win32" | "posix"): Promise<string> {
	const { platform } = await import("node:os");
	if (mockedPlatform !== undefined) {
		vi.mocked(platform).mockReturnValue(mockedPlatform === "win32" ? "win32" : "linux");
	}
	const { default: obsidianBrainAideTemplate } = await import("./index.js");
	return obsidianBrainAideTemplate();
}

async function writeBrainAide(root: string, content: string): Promise<void> {
	await mkdir(join(root, ".aide", "config"), { recursive: true });
	await writeFile(join(root, ".aide", "config", "brain.aide"), content, "utf-8");
}

// ---------------------------------------------------------------------------
// path slot is YAML null in every emission
// ---------------------------------------------------------------------------

describe("path slot is YAML null in every emission", () => {
	it("on POSIX: parsed args at index 0 is exactly null", async () => {
		const content = await getTemplate("posix");
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.mcpServerConfig.args[0]).toBeNull();
	});

	it("on win32: parsed args at index 0 is exactly null", async () => {
		const content = await getTemplate("win32");
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.mcpServerConfig.args[0]).toBeNull();
	});

	it("the literal token '<BRAIN_PATH>' does not appear anywhere in the template output", async () => {
		const posixContent = await getTemplate("posix");
		expect(posixContent).not.toContain("<BRAIN_PATH>");

		const win32Content = await getTemplate("win32");
		expect(win32Content).not.toContain("<BRAIN_PATH>");
	});

	it("interpolateArgs preserves null at the path slot — not coerced to empty string, not skipped", async () => {
		const content = await getTemplate("posix");
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		const brainAideConfig: BrainAideConfig = { name: result.name, mcpServerConfig: result.mcpServerConfig };
		const interpolated = interpolateArgs(brainAideConfig);

		// null at args[0] — must be null, not "" and not absent
		expect(interpolated[0]).toBeNull();
		expect(interpolated).toHaveLength(result.mcpServerConfig.args.length);
	});
});

// ---------------------------------------------------------------------------
// Round-trip parses cleanly under the new schema
// ---------------------------------------------------------------------------

describe("round-trip parses cleanly under the new schema", () => {
	it("template output round-trips through parseBrainAide with kind ok", async () => {
		const content = await getTemplate();

		await writeBrainAide(tempDir, content);
		const result = await parseBrainAide(tempDir);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.name).toBe("obsidian");
		expect(result.playbookIndex.length).toBeGreaterThan(0);
		expect(result.researchIndex.length).toBeGreaterThan(0);
	});

	it("parseBrainAideFromString produces the same ok result as writing to disk", async () => {
		const content = await getTemplate();

		await writeBrainAide(tempDir, content);
		const fromDisk = await parseBrainAide(tempDir);
		const fromString = parseBrainAideFromString(content);

		expect(fromDisk.kind).toBe("ok");
		expect(fromString.kind).toBe("ok");
		expect(fromDisk).toEqual(fromString);
	});
});

// ---------------------------------------------------------------------------
// Contract body shape
// ---------------------------------------------------------------------------

describe("contract body shape", () => {
	it("result.kind is ok — parser accepts the full contract, so a fresh scaffold boots clean", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
	});

	it("orientation is a non-empty string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(typeof result.orientation).toBe("string");
		expect(result.orientation.length).toBeGreaterThan(0);
	});

	it("config is a non-empty string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(typeof result.config).toBe("string");
		expect(result.config.length).toBeGreaterThan(0);
	});

	it("playbookIndex is a non-empty string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(typeof result.playbookIndex).toBe("string");
		expect(result.playbookIndex.length).toBeGreaterThan(0);
	});

	it("studyPlaybook is a non-empty string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(typeof result.studyPlaybook).toBe("string");
		expect(result.studyPlaybook.length).toBeGreaterThan(0);
	});

	it("updatePlaybook is a non-empty string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(typeof result.updatePlaybook).toBe("string");
		expect(result.updatePlaybook.length).toBeGreaterThan(0);
	});

	it("researchIndex is a non-empty string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(typeof result.researchIndex).toBe("string");
		expect(result.researchIndex.length).toBeGreaterThan(0);
	});

	it.each(brainContract.map(({ field }) => field))("contract field %s is non-empty", async (field) => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result[field].trim().length).toBeGreaterThan(0);
	});

	it("every body section is pairwise byte-distinct", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		const sections = brainContract.map(({ field }) => result[field]);
		expect(sections).toHaveLength(brainContract.length);

		for (let i = 0; i < sections.length; i++) {
			for (let j = i + 1; j < sections.length; j++) {
				expect(sections[i]).not.toBe(sections[j]);
			}
		}
	});
});

// ---------------------------------------------------------------------------
// Playbook-index section preserves sentinel structure
// ---------------------------------------------------------------------------

describe("Playbook-index section preserves sentinel structure", () => {
	it("playbookIndex contains the H1 title '# Coding Playbook'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.playbookIndex).toContain("# Coding Playbook");
	});

	it("playbookIndex contains '## Task Routing' (top-level sub-section under # Coding Playbook)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.playbookIndex).toMatch(/^## Task Routing$/m);
	});

	it("playbookIndex contains '[[your-conventions-note]]'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.playbookIndex).toContain("[[your-conventions-note]]");
	});

	it("playbookIndex contains '[[your-folder-structure-note]]'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.playbookIndex).toContain("[[your-folder-structure-note]]");
	});

	it("playbookIndex contains '## How to Use This Index' (parent for Always Read First)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.playbookIndex).toMatch(/^## How to Use This Index$/m);
	});

	it("playbookIndex does NOT contain procedural Step-1/Step-2/Step-3 narration", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.playbookIndex).not.toContain("Step 1:");
		expect(result.playbookIndex).not.toContain("Step 2:");
		expect(result.playbookIndex).not.toContain("Step 3:");
	});
});

// ---------------------------------------------------------------------------
// studyPlaybook section ships the navigation methodology
// ---------------------------------------------------------------------------

describe("studyPlaybook section ships the navigation methodology", () => {
	it("studyPlaybook starts with an H1 heading", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.studyPlaybook.trimStart().startsWith("# ")).toBe(true);
	});

	it("studyPlaybook contains 'Step 1' procedural marker", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.studyPlaybook.includes("Step 1")).toBe(true);
	});

	it("studyPlaybook contains 'Step 2' procedural marker", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.studyPlaybook.includes("Step 2")).toBe(true);
	});

	it("studyPlaybook contains 'Step 3' procedural marker", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.studyPlaybook.includes("Step 3")).toBe(true);
	});

	it("studyPlaybook contains 'Navigation Rules' heading", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.studyPlaybook.includes("Navigation Rules")).toBe(true);
	});

	it("studyPlaybook contains the depth-counting example anchor", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.studyPlaybook).toMatch(/depth 0/i);
		expect(result.studyPlaybook).toMatch(/depth 1/i);
	});

	it("studyPlaybook contains the [[wikilink]] literal substring (user-owned-section carve-out)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.studyPlaybook.includes("[[")).toBe(true);
		expect(result.studyPlaybook.includes("]]")).toBe(true);
	});
});

// ---------------------------------------------------------------------------
// updatePlaybook section ships the playbook-maintenance methodology
// ---------------------------------------------------------------------------

describe("updatePlaybook section ships the playbook-maintenance methodology", () => {
	it("updatePlaybook is non-empty and contains '# Update Playbook'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook.trim().length).toBeGreaterThan(0);
		expect(result.updatePlaybook).toContain("# Update Playbook");
	});

	it("updatePlaybook describes the three-layer playbook structure (root hub, section hubs, child notes)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).toContain("Root hub");
		expect(result.updatePlaybook).toContain("Section hubs");
		expect(result.updatePlaybook).toContain("Child notes");
	});

	it("updatePlaybook references the section-hub Subnotes table as the per-section index", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).toContain("## Subnotes");
	});

	it("updatePlaybook references the root-hub Task Routing table as the task-domain index", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).toContain("## Task Routing");
	});

	it("updatePlaybook is backend-agnostic — names no mcp__brain__* tools (those belong in orientation)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).not.toContain("mcp__brain__patch_note");
		expect(result.updatePlaybook).not.toContain("mcp__brain__write_note");
		expect(result.updatePlaybook).not.toContain("mcp__brain__read_note");
	});

	it("updatePlaybook contains the routing-table drift-check anchor string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).toContain("Routing-table drift check");
	});

	it("updatePlaybook is byte-distinct from studyPlaybook", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).not.toBe(result.studyPlaybook);
	});

	it("updatePlaybook anchors the scope-guard ('## What Belongs Here'), the folder-tree layout ('## Layout'), the progressive-disclosure rule ('## Note Scope'), the per-entry shape ('## Entry Format'), and the wikilink rule ('## Wikilink Format')", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).toMatch(/^## What Belongs Here$/m);
		expect(result.updatePlaybook).toMatch(/^## Layout$/m);
		expect(result.updatePlaybook).toMatch(/^## Note Scope/m);
		expect(result.updatePlaybook).toMatch(/^## Entry Format$/m);
		expect(result.updatePlaybook).toMatch(/^## Wikilink Format$/m);
	});

	it("updatePlaybook embeds the layout tree (illustrative section folders)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		// Tree shape — contains the root header and at least one labelled section folder.
		expect(result.updatePlaybook).toContain("coding-playbook/");
		expect(result.updatePlaybook).toContain("foundations.md");
	});

	it("updatePlaybook delegates structural orientation to study-playbook (pointer present)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).toContain("coding-playbook/study-playbook.md");
	});

	it("updatePlaybook uses the generic provenance placeholder '<project-name>' and does not leak any private project name", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.updatePlaybook).toContain("<project-name>");
		// Guard against private-project name leakage in the seed bytes shipped to all users.
		expect(result.updatePlaybook).not.toMatch(/tetsukod/i);
	});
});

// ---------------------------------------------------------------------------
// config section ships the Obsidian wiring flow
// ---------------------------------------------------------------------------

describe("config section ships the Obsidian wiring flow", () => {
	it("config is non-empty", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config.trim().length).toBeGreaterThan(0);
	});

	it("config mentions mcpServerConfig.args (the field that carries the brain path)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).toContain("mcpServerConfig.args");
	});

	it("config describes YAML null as the unwired-state signal", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).toContain("YAML null");
	});

	it("config describes the last entry of mcpServerConfig.args as the unwired-state signal", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).toContain("last entry of `mcpServerConfig.args`");
	});

	it("config gives the argument shape for Obsidian wiring and names no slash command", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).toContain("`config [<absolute-path>]`");
		expect(result.config).not.toContain("/aide:");
	});

	it("config contains a restart-style instruction", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).toContain("Restart");
	});

	it("config mentions mcp__brain__write_note (the entry-point seeding tool)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).toContain("mcp__brain__write_note");
	});

	it("config seeds from the content-free summary: names brainSummary.sections, role seed, seedPath, aide_brain and found", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).toContain("brainSummary.sections");
		expect(result.config).toContain("aide_brain");
		expect(result.config).toContain("found");
		expect(result.config).not.toContain("brainContract");
		expect(result.config).toContain("`seed`");
		expect(result.config).toContain("seedPath");
		expect(result.config).toContain("Brain config (brain.aide)");
	});

	it("config no longer restates the seed-path list (the contract owns it)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		const seedPaths = brainContract.flatMap((entry) => (entry.role === "seed" ? [entry.seedPath] : []));
		expect(seedPaths.length).toBeGreaterThan(0);
		for (const seedPath of seedPaths) expect(result.config).not.toContain(seedPath);
	});

	it("config does not contain the retired <BRAIN_PATH> sentinel", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.config).not.toContain("<BRAIN_PATH>");
	});
});

// ---------------------------------------------------------------------------
// Research-index section ships structural seed
// ---------------------------------------------------------------------------

describe("Research-index section ships structural seed", () => {
	it("researchIndex contains the H1 title '# Research'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.researchIndex).toContain("# Research");
	});

	it("researchIndex contains '### Domains' (nested heading at H3)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.researchIndex).toContain("### Domains");
	});

	it("researchIndex contains '### Domain Hubs'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.researchIndex).toContain("### Domain Hubs");
	});

	it("researchIndex does NOT contain '## Domains' at the start of a line", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.researchIndex).not.toMatch(/^## Domains$/m);
	});

	it("researchIndex does NOT contain '## Domain Hubs' at the start of a line", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.researchIndex).not.toMatch(/^## Domain Hubs$/m);
	});

	it("researchIndex has no top-level '## ' heading at all", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.researchIndex).not.toMatch(/^## .+$/m);
	});

	it.each([
		"research/rubric.md",
		"research/template.md",
		"research/<domain>/YYYY-MM-DD-<topic-slug>.md",
		"research/<domain>/<domain>.md",
		"mcp__brain__read_note",
		"mcp__brain__search_notes",
		"mcp__brain__write_note",
		"mcp__brain__patch_note",
		"mcp__brain__update_frontmatter",
	])("researchIndex names %s", async (name) => {
		const result = parseBrainAideFromString(await getTemplate());
		if (result.kind !== "ok") throw new Error(`template did not parse: ${result.kind}`);

		expect(result.researchIndex).toContain(name);
	});

	it("researchIndex keeps its original subsections and adds the three new ones between How to Use and Domain Hubs", async () => {
		const result = parseBrainAideFromString(await getTemplate());
		if (result.kind !== "ok") throw new Error(`template did not parse: ${result.kind}`);

		const headings = result.researchIndex.match(/^### .+$/gm);
		expect(headings).toEqual([
			"### Domains",
			"### How to Use This Index",
			"### Reaching the Brain",
			"### Filing Research",
			"### Rubric and Template",
			"### Domain Hubs",
			"### Contents",
		]);
	});
});

// ---------------------------------------------------------------------------
// No nested '## ' headings inside orientation or researchIndex sections
// ---------------------------------------------------------------------------

describe("no nested '## ' headings inside orientation or researchIndex sections", () => {
	it("orientation contains no '^## .+$' lines", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).not.toMatch(/^## .+$/m);
	});

	it("researchIndex contains no '^## .+$' lines", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.researchIndex).not.toMatch(/^## .+$/m);
	});
});

// ---------------------------------------------------------------------------
// Parsed frontmatter contains exactly the new flat fields
// ---------------------------------------------------------------------------

describe("parsed frontmatter contains exactly the new flat fields", () => {
	it("name is obsidian", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.name).toBe("obsidian");
	});

	it("mcpServerConfig.command is a non-empty string", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(typeof result.mcpServerConfig.command).toBe("string");
		expect(result.mcpServerConfig.command.length).toBeGreaterThan(0);
	});

	it("mcpServerConfig.args is a non-empty array with null at the last (path) slot", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		const { args } = result.mcpServerConfig;
		expect(Array.isArray(args)).toBe(true);
		expect(args.length).toBeGreaterThan(0);
		// Last element is null — the unwired-path slot
		expect(args[args.length - 1]).toBeNull();
	});

	it("kanban is declared as a folder source with the path unfilled", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.kanban).toEqual({ state: "declared", source: "folder", path: null });
	});

	it("result has no connector, rootPath, entryFile, or tools keys on the ok variant", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(Object.prototype.hasOwnProperty.call(result, "connector")).toBe(false);
		expect(Object.prototype.hasOwnProperty.call(result, "rootPath")).toBe(false);
		expect(Object.prototype.hasOwnProperty.call(result, "entryFile")).toBe(false);
		expect(Object.prototype.hasOwnProperty.call(result, "tools")).toBe(false);
	});
});

// ---------------------------------------------------------------------------
// Orientation body uses storage-agnostic vocabulary and lists its entry-point artifacts
// ---------------------------------------------------------------------------

describe("orientation body uses storage-agnostic vocabulary and lists its entry-point artifacts", () => {
	it("orientation is non-empty", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation.trim().length).toBeGreaterThan(0);
	});

	it("orientation contains mcp__brain__read_note", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).toContain("mcp__brain__read_note");
	});

	it("orientation contains mcp__brain__search_notes", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).toContain("mcp__brain__search_notes");
	});

	it("orientation contains coding-playbook/coding-playbook.md", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).toContain("coding-playbook/coding-playbook.md");
	});

	it("orientation contains coding-playbook/study-playbook.md", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).toContain("coding-playbook/study-playbook.md");
	});

	it("orientation contains coding-playbook/update-playbook.md (new fourth entry-point artifact)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).toContain("coding-playbook/update-playbook.md");
	});

	it("orientation contains research/research.md", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).toContain("research/research.md");
	});

	it("orientation does not contain the word 'vault'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).not.toMatch(/\bvault\b/i);
	});

	it("orientation does not contain the word 'wikilink'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).not.toMatch(/\bwikilinks?\b/i);
	});

	it("orientation does not contain the standalone word 'hub'", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		expect(result.orientation).not.toMatch(/\bhub\b/i);
	});
});

// ---------------------------------------------------------------------------
// interpolateArgs is a no-op on the default scaffold
// ---------------------------------------------------------------------------

describe("interpolateArgs is a no-op on the default scaffold", () => {
	it("interpolated args deep-equal original args — null preserved at path slot", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		const brainAideConfig: BrainAideConfig = { name: result.name, mcpServerConfig: result.mcpServerConfig };
		const interpolated = interpolateArgs(brainAideConfig);
		expect(interpolated).toEqual(result.mcpServerConfig.args);
	});

	it("no arg element matches the ${...} regex (null is not an interpolation target)", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		for (const arg of result.mcpServerConfig.args) {
			if (arg !== null) {
				expect(arg).not.toMatch(/\$\{.+\}/);
			}
		}
	});

	it("interpolateArgs does not mutate the parsed config args", async () => {
		const content = await getTemplate();
		const result = parseBrainAideFromString(content);

		expect(result.kind).toBe("ok");
		if (result.kind !== "ok") return;

		const brainAideConfig: BrainAideConfig = { name: result.name, mcpServerConfig: result.mcpServerConfig };
		const originalArgs = [...result.mcpServerConfig.args];
		interpolateArgs(brainAideConfig);
		expect(result.mcpServerConfig.args).toEqual(originalArgs);
	});
});

// ---------------------------------------------------------------------------
// Schema does not include intent-spec or deprecated fields
// ---------------------------------------------------------------------------

describe("schema does not include intent-spec or deprecated fields", () => {
	it("content.split('\\n---\\n') yields at least frontmatter + body", async () => {
		const content = await getTemplate();

		expect(content.split("\n---\n").length).toBeGreaterThanOrEqual(2);
	});

	it("frontmatter block contains name and mcpServerConfig", async () => {
		const content = await getTemplate();
		const frontmatterBlock = content.split("\n---\n")[0];

		expect(frontmatterBlock).toMatch(/^name:/m);
		expect(frontmatterBlock).toMatch(/^mcpServerConfig:/m);
		expect(frontmatterBlock).toMatch(/^kanban:/m);
	});

	it("frontmatter block does not contain intent-spec fields", async () => {
		const content = await getTemplate();
		const frontmatterBlock = content.split("\n---\n")[0];

		expect(frontmatterBlock).not.toMatch(/^scope:/m);
		expect(frontmatterBlock).not.toMatch(/^outcomes:/m);
		expect(frontmatterBlock).not.toMatch(/^intent:/m);
		expect(frontmatterBlock).not.toMatch(/^status:/m);
	});

	it("frontmatter block does not contain deprecated schema fields", async () => {
		const content = await getTemplate();
		const frontmatterBlock = content.split("\n---\n")[0];

		expect(frontmatterBlock).not.toMatch(/^connector:/m);
		expect(frontmatterBlock).not.toMatch(/^rootPath:/m);
		expect(frontmatterBlock).not.toMatch(/^entryFile:/m);
		expect(frontmatterBlock).not.toMatch(/^tools:/m);
	});
});


// ---------------------------------------------------------------------------
// Kanban seed sections: index and the eleven operation guides
// ---------------------------------------------------------------------------

type KanbanField = Extract<(typeof brainContract)[number]["field"], `kanban${string}`>;

/** The twelve kanban contract fields, index first. */
const KANBAN_FIELDS = brainContract.map(({ field }) => field).filter((field): field is KanbanField => field.startsWith("kanban"));

/** The eleven operation guides: contract field, `# ` title, and the heading outline each guide ships. */
const GUIDES: ReadonlyArray<{ field: KanbanField; title: string; outline: string[] }> = [
	{
		field: "kanbanCreate",
		title: "Create",
		outline: [
			"# Create",
			"## Who does what",
			"## Step 1 — Gather task details",
			"## Step 2 — Propose the task",
			"## Step 3 — Write the task",
			"## Step 4 — Confirm",
		],
	},
	{
		field: "kanbanWork",
		title: "Work",
		outline: [
			"# Work",
			"## Architecture",
			"## Mode discipline",
			"## Checklist",
			"## Step 0 — Enter planning mode",
			"## Step 1 — Find tasks (`kanban-maintainer`)",
			"## Step 2 — Present and pick",
			"## Step 3 — Deferred",
			"## Step 4 — Investigate and plan (main agent, planning mode)",
			"### 4a — Load conventions",
			"### 4b — Load context",
			"### 4c — Investigate the codebase",
			"### 4d — Devise the plan",
			"### 4e — Open questions (if any)",
			"## Step 5 — Hard stop: present the plan",
			"## Step 5b — Activate the task (`kanban-maintainer`)",
			"## Step 6 — Implement (main agent, act mode)",
			"### 6a — Implement the changes",
			"### 6b — Type check",
			"### 6c — Write and run tests",
			"## Step 7 — Review (main agent, planning mode)",
			"### 7a — Get the diff",
			"### 7b — Read the changed files in full",
			"### 7c — Review against each criterion",
			"### 7d — Produce the review",
			"### 7e — Present the review and check the verdict",
			"## Step 8 — Revision loop (forward-only)",
			"### 8a — Re-investigate (planning mode)",
			"### 8b — Implement the revisions (act mode)",
			"### 8c — Re-review (planning mode)",
			"### 8d — Present and check the verdict",
		],
	},
	{
		field: "kanbanManage",
		title: "Manage",
		outline: [
			"# Manage",
			"## Step 1 — Determine the project",
			"## Step 2 — List the tasks",
			"## Step 3 — Check the cleanup rules",
			"## Step 4 — Present tasks and findings",
			"## Step 5 — Apply what the user approved",
			"## Step 6 — Confirm",
		],
	},
	{
		field: "kanbanMove",
		title: "Move",
		outline: [
			"# Move",
			"## Step 1 — Parse the target",
			"## Step 2 — Identify the task from session context",
			"## Step 3 — Determine the project",
			"## Step 4 — Find the task",
			"## Step 5 — Propose the move",
			"## Step 6 — Set the status",
			"## Step 7 — Confirm",
		],
	},
	{
		field: "kanbanComplete",
		title: "Complete",
		outline: [
			"# Complete",
			"## Step 1 — Parse flags",
			"## Step 2 — Identify the task from session context",
			"## Step 3 — Determine the project",
			"## Step 4 — Find the task",
			"## Step 5 — Set the status",
			"## Step 6 — Confirm",
		],
	},
	{
		field: "kanbanStash",
		title: "Stash",
		outline: [
			"# Stash",
			"## Step 1 — Identify the task from session context",
			"## Step 2 — Determine the project",
			"## Step 3 — Read the task",
			"## Step 4 — Gather session context",
			"### 4a — Git changes (if in a git repo)",
			"### 4b — Conversation review",
			"## Step 5 — Compose and append the stash entry",
			"## Step 6 — Update frontmatter",
			"## Step 7 — Confirm",
		],
	},
	{
		field: "kanbanReview",
		title: "Review",
		outline: [
			"# Review",
			"## Delegation rules",
			"## Step 1 — Run the review",
			"## Step 2 — Present the review",
			"## Step 3 — Record the review",
			"## Step 4 — Fix cycle (only if changes were requested)",
			"### 4a — Investigate the findings",
			"### 4b — Present the plan and handle open questions",
			"### 4c — Implement the fixes",
			"### 4d — Present results",
		],
	},
	{
		field: "kanbanPlanSprint",
		title: "Plan Sprint",
		outline: [
			"# Plan Sprint",
			"## Step 1 — Determine the project",
			"## Step 2 — Name the sprint",
			"## Step 3 — Choose the tasks",
			"## Step 4 — Propose the plan",
			"## Step 5 — Write the plan",
			"## Step 6 — Confirm",
			"## Rename a sprint",
		],
	},
	{
		field: "kanbanStartSprint",
		title: "Start Sprint",
		outline: [
			"# Start Sprint",
			"## Step 1 — Determine the project and the sprint",
			"## Step 2 — Check the sprint's status",
			"## Step 3 — Propose the start",
			"## Step 4 — Mark the sprint active",
			"## Step 5 — Set its tasks to Todo",
			"## Step 6 — Confirm",
		],
	},
	{
		field: "kanbanCloseSprint",
		title: "Close Sprint",
		outline: [
			"# Close Sprint",
			"## Step 1 — Determine the project and the sprint",
			"## Step 2 — Ask where unfinished tasks go",
			"## Step 3 — Propose the close",
			"## Step 4 — Hand on the unfinished tasks",
			"## Step 5 — Archive the Done tasks",
			"## Step 6 — Mark the sprint closed",
			"## Step 7 — Confirm",
			"## Archive a sprint",
		],
	},
	{
		field: "kanbanEpic",
		title: "Epic",
		outline: [
			"# Epic",
			"## Step 1 — Determine the project",
			"## Step 2 — Gather the epic's details",
			"## Step 3 — Propose the change",
			"## Step 4 — Write the epic",
			"## Step 5 — Mark an epic done",
			"## Step 6 — Confirm",
		],
	},
];

/** The operations in contract order, as the index's `[[kanban/guide/<op>|` links name them. */
const OPERATIONS = [
	"create",
	"work",
	"manage",
	"move",
	"complete",
	"stash",
	"review",
	"plan-sprint",
	"start-sprint",
	"close-sprint",
	"epic",
];

/** Headings the index owns; no guide may restate them. */
const SHARED_HEADINGS = [
	"## Projects and Folders",
	"## Tasks",
	"## Sprints",
	"## Epics",
	"## Roadmap",
	"## Project",
	"## Listing Tasks",
	"## Cleanup Rules",
	"## Reaching the Tasks",
];

/** Tokens that identified the user's own projects in the source guide. */
const PROJECT_SPECIFIC_TOKENS = [
	"tetsukodai",
	"tetsukod.ai",
	"cold-outreach-analyzer",
	"aidemd",
	"apollo",
	"brain-contract-and-create-repair-command",
];

/** The orientation's final paragraph, spelled out independently of the template. */
const ORIENTATION_POINTER =
	"Project work is tracked as kanban tasks in per-project folders under `kanban/<project>/`: one note per task in `tasks/`, whose `status` field is its state, and the project's sprint and epic notes. Before any task operation, read the kanban index at `kanban/kanban.md`, then read only the guide it links for the operation you are performing.";

/** The orientation's last paragraph, spelled out independently of the template. */
const ORIENTATION_PROJECTS =
	"Every project has its own note, and the projects index at `projects/projects.md` links each one with a line. A project note's frontmatter records the project's folder on each machine (keyed by machine id), its kanban tag and its place in a system, so read the index and those notes to find related projects and systems. Before writing or updating a project note, read the project-note guide at `projects/guide/project-note.md`.";

/** Parses the template and returns the ok result, failing the test if the template does not parse. */
async function parseTemplate() {
	const result = parseBrainAideFromString(await getTemplate());
	if (result.kind !== "ok") throw new Error(`template did not parse: ${result.kind}`);
	return result;
}

/** Returns the `---` frontmatter block of a seed section, without its fences, or null when the section has none. */
function readFrontmatter(section: string): string | null {
	const trimmed = section.trimStart();
	if (!trimmed.startsWith("---\n")) return null;
	const end = trimmed.indexOf("\n---\n", 3);
	return end === -1 ? null : trimmed.slice(4, end);
}

/** Returns the section text after its frontmatter block. */
function readBody(section: string): string {
	const trimmed = section.trimStart();
	return trimmed.slice(trimmed.indexOf("\n---\n", 3) + 5);
}

/** Returns the column-0 heading lines of a markdown text, skipping fenced code blocks and blockquoted lines. */
function extractOutline(text: string): string[] {
	const headings: string[] = [];
	let inFence = false;
	for (const line of text.split("\n")) {
		if (line.trimStart().startsWith("```")) {
			inFence = !inFence;
			continue;
		}
		if (inFence || line.startsWith(">")) continue;
		if (/^#{1,6} /.test(line)) headings.push(line);
	}
	return headings;
}

describe("kanbanIndex section ships the shared rules and the operations list", () => {
	it("opens with frontmatter tagged tasks, workflow, hub", async () => {
		const result = await parseTemplate();

		expect(readFrontmatter(result.kanbanIndex)).toBe("tags:\n  - tasks\n  - workflow\n  - hub");
	});

	it("has the '# Kanban' title directly after the frontmatter", async () => {
		const result = await parseTemplate();

		expect(readBody(result.kanbanIndex).startsWith("# Kanban\n")).toBe(true);
	});

	it("contains the shared-rule headings in order", async () => {
		const result = await parseTemplate();

		const headings = [
			"## Operations",
			"## Projects and Folders",
			"## Tasks",
			"## Sprints",
			"## Epics",
			"## Roadmap",
			"## Project",
			"## Listing Tasks",
			"## Cleanup Rules",
			"## Reaching the Tasks",
		];
		const positions = headings.map((heading) => result.kanbanIndex.indexOf(`\n${heading}\n`));
		for (const position of positions) expect(position).toBeGreaterThan(-1);
		expect([...positions].sort((a, b) => a - b)).toEqual(positions);
	});

	it.each(OPERATIONS)("links the %s guide", async (operation) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain(`[[kanban/guide/${operation}|`);
	});

	it("holds no step headings — procedures live in the guides", async () => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).not.toMatch(/^#{2,4} Step\b/m);
	});

	it.each([
		"p3",
		"Related: [[projects/<project-note>|<display-name>]]",
		"mcp__brain__list_directory",
		"mcp__brain__move_note",
		"**Wrong or missing project.**",
		"kanban/<project>/tasks/<slug>.md",
	])("keeps the anchor %s", async (anchor) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain(anchor);
	});

	it.each([
		"[[<card-slug>]]",
		"<P#> <TYPE>: <summary>",
		"%% kanban:settings",
		"kanban-plugin",
		"mcp__brain__read_note_lines",
		"kanban/board.md",
		"**Done overflow.**",
		"Archive action",
		"roadmap.md",
		"kanban/guide/rank",
		"**Old layout.**",
		"**Link to a missing task.**",
		"**Unranked task.**",
		"for navigation only",
		"**Two active sprints.**",
		"**Task outside the active sprint.**",
		"kanban/<project>/<folder>/<slug>.md",
		"blocked-by",
	])("drops the retired anchor %s", async (anchor) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).not.toContain(anchor);
	});
});

describe.each(GUIDES)("$field guide", ({ field, title, outline }) => {
	it("opens with frontmatter tagged tasks, workflow", async () => {
		const result = await parseTemplate();

		expect(readFrontmatter(result[field])).toBe("tags:\n  - tasks\n  - workflow");
	});

	it("has its operation title as the first heading", async () => {
		const result = await parseTemplate();

		expect(extractOutline(readBody(result[field]))[0]).toBe(`# ${title}`);
	});

	it("links back to the index with the fixed 'Part of' line", async () => {
		const result = await parseTemplate();

		expect(result[field]).toContain("Part of [[kanban/kanban|Kanban]].");
	});

	it("has exactly its heading outline, in order", async () => {
		const result = await parseTemplate();

		expect(extractOutline(readBody(result[field]))).toEqual(outline);
	});

	it.each(SHARED_HEADINGS)("does not restate the index's %s", async (heading) => {
		const result = await parseTemplate();

		expect(result[field]).not.toContain(`\n${heading}\n`);
	});
});

describe("kanbanIndex section teaches the sprint layout", () => {
	it.each(["tasks/", "sprints/", "epics/"])("names the layout folder %s", async (folder) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain(`\`${folder}\``);
	});

	it.each(["sprints/<name>.md", "epics/<slug>.md"])("names the note kind %s", async (note) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain(note);
	});

	it("states the sprint statuses planned, active, closed and archived and the epic statuses open and done", async () => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain("`status`: `planned`, `active`, `closed` or `archived`");
		expect(result.kanbanIndex).toContain("`status`: `open` or `done`");
	});

	it("states the four sprint moves, the stamps they write and that a sprint is never deleted", async () => {
		const result = await parseTemplate();

		let from = 0;
		for (const anchor of [
			"Every other move is refused.",
			"A stamp is never cleared, and a sprint is never deleted or moved.",
			"Any number of sprints may be `active` at once.",
		]) {
			const at = result.kanbanIndex.indexOf(anchor, from);
			expect(at, anchor).toBeGreaterThanOrEqual(from);
			from = at;
		}
		expect(result.kanbanIndex).toContain("closedAt");
		expect(result.kanbanIndex).toContain("archivedAt");
	});
});

describe("kanbanIndex section states the task fields", () => {
	it.each([
		"Each task is one markdown file at `kanban/<project>/tasks/<slug>.md`.",
		"There is no board file and no board folder. The board is a view of the project's tasks by `status` and `sprint`.",
		"**A task's state is its `status` field, never its folder.**",
		"A project folder may lack any of the three folders: a missing one means none yet.",
		"`status`: required, one of `backlog`, `todo`, `in-progress`, `in-review`, `done` or `archived`",
		"**A task's status is independent of its sprint.**",
		"Every multi-word frontmatter key is camelCase.",
		"`blockedBy`",
		"[[kanban/myproject/tasks/add-email-validation]]",
	])("states %s", async (anchor) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain(anchor);
	});
});

describe("kanbanIndex section carries every board rule", () => {
	it.each([
		["open tasks", "Open tasks are those whose `status` is `backlog`, `todo`, `in-progress` or `in-review`."],
		["the Backlog groups", "**Backlog**, in groups: one per active sprint (by `start`, then name), then one per planned sprint (the same order), then one per other sprint name (closed and archived sprints, and names with no sprint note) by name, then the unassigned rest."],
		["the Todo, In Progress and In Review line", "**Todo**, **In Progress** and **In Review**: every task of that status, whatever its sprint, each sorted by priority, then newest `updated`, with its sprint named."],
		["the Done line", "**Done**: a count, unless the user asks for the tasks."],
		["the Archived line", "**Archived**: left out unless the user asks for them, newest `updated` first."],
		["the sprint listing order", "Sprints are listed active first, then planned (each by `start`, then name), then closed by newest `closedAt`; archived sprints only when asked, by newest `archivedAt`."],
		["how to find the sprints", "To find the sprints, list `kanban/<project>/sprints/` (none yet if the folder is missing) and read each note's `status`."],
		["a missing sprints or epics folder", "a missing one means none yet."],
		["the title rule", "A task's title is its `# ` heading, the body's first line."],
		["the long-title fix", "The fix rewrites the `# ` heading and puts the removed detail at the top of the description."],
		["the project-field fix", "The fix sets the field to the folder's project or moves the task to the `tasks/` folder of the project its field names, as the user chose."],
		["the updated rule for fixes", "Every fix updates the task's `updated` field."],
		["the confirm rule", "After a change, confirm it landed: read again every note it changed."],
		["the format-break rule", "is unreadable to every tool that shows the board."],
		["the no-order-field rule", "A task has no field for its order."],
		["the derived roadmap", "The roadmap is not a note and nothing writes it."],
		["the one-home rule", "No note lists tasks."],
		["the sprint note body", "Body: `# <name>` and nothing else."],
		["the epic note body", "Body: `# <title>` and nothing else."],
		["the approvals rule", "**Approvals name what each task becomes.**"],
		["what the approvals name", "names, for each task it touches, its status, its sprint and its epic, before and after; a close that creates a sprint also names that sprint's name, goal and dates."],
		["the Close Sprint line", "close an active sprint: its Done tasks are archived and its unfinished tasks go to a sprint you name or none; or archive a closed sprint, or a planned one that never ran."],
	])("states %s", async (_rule, anchor) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain(anchor);
	});

	it.each(["long-title", "stale-review", "project-field"])("names the cleanup rule short name %s", async (name) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).toContain(`Short name \`${name}\`.`);
	});

	it.each(["two-active-sprints", "outside-sprint"])("does not name the retired cleanup rule %s", async (name) => {
		const result = await parseTemplate();

		expect(result.kanbanIndex).not.toContain(name);
	});

	it("places Listing Tasks between Project and Cleanup Rules", async () => {
		const result = await parseTemplate();

		const listing = result.kanbanIndex.indexOf("\n## Listing Tasks\n");
		expect(listing).toBeGreaterThan(result.kanbanIndex.indexOf("\n## Project\n"));
		expect(listing).toBeLessThan(result.kanbanIndex.indexOf("\n## Cleanup Rules\n"));
	});
});

describe("each new sprint guide keeps its load-bearing rule", () => {
	it.each([
		[
			"kanbanStartSprint",
			"marks the sprint active before any task changes",
			["## Step 4 — Mark the sprint active", "Set `status: active` in the sprint note. Do this first, before any task changes.", "## Step 5 — Set its tasks to Todo"],
		],
		[
			"kanbanPlanSprint",
			"writes the sprint note before it tags the tasks",
			["## Step 5 — Write the plan", "Create or rewrite `kanban/<project>/sprints/<name>.md`", "Set `sprint` to this sprint's name"],
		],
		[
			"kanbanCloseSprint",
			"asks once, hands on unfinished tasks, archives Done, then marks the sprint closed last",
			[
				"ask once, for all of them",
				"**A planned or active sprint:**",
				"**A new sprint:**",
				"**No sprint.**",
				"Their status does not change",
				"## Step 4 — Hand on the unfinished tasks",
				"write its note first",
				"## Step 5 — Archive the Done tasks",
				"set `status: archived`",
				"## Step 6 — Mark the sprint closed",
				"Set `status: closed` and `closedAt` to the current datetime",
				"Do this last.",
				"## Archive a sprint",
				"Never clear `closedAt`.",
			],
		],
		[
			"kanbanEpic",
			"marks an epic done by its status alone, on the user's yes",
			["## Step 5 — Mark an epic done", "Only on the user's yes: set `status: done` in the epic note."],
		],
	] as const)("%s %s", async (field, _rule, anchors) => {
		const result = await parseTemplate();

		let from = 0;
		for (const anchor of anchors) {
			const at = result[field].indexOf(anchor, from);
			expect(at, anchor).toBeGreaterThanOrEqual(from);
			from = at;
		}
	});

	it.each(["Other active sprints stay as they are: any number may run at once.", "they do not block the start."])("Start Sprint is not blocked by other active sprints: contains %s", async (anchor) => {
		const result = await parseTemplate();

		expect(result.kanbanStartSprint).toContain(anchor);
	});

	it.each(["Check that no other sprint is active", "Another sprint is `active`: refuse."])("Start Sprint is not blocked by other active sprints: does not contain %s", async (anchor) => {
		const result = await parseTemplate();

		expect(result.kanbanStartSprint).not.toContain(anchor);
	});

	it("Close Sprint does not offer the unassigned backlog", async () => {
		const result = await parseTemplate();

		expect(result.kanbanCloseSprint).not.toContain("**The unassigned backlog.**");
	});
});

describe("Create guide defaults a new task to backlog", () => {
	it("defaults the status to backlog and writes the task into the tasks folder", async () => {
		const result = await parseTemplate();

		expect(result.kanbanCreate).toContain("Without one, `STATUS` is `backlog`.");
		expect(result.kanbanCreate).toContain("`kanban/<project>/tasks/<slug>.md`");
		expect(result.kanbanCreate).toContain("STATUS: <status>");
	});

	it("describes only the current flags: no --backlog", async () => {
		const result = await parseTemplate();

		expect(result.kanbanCreate).not.toContain("--backlog");
	});
});

describe("the active-sprint lookup lives in the index alone", () => {
	it.each(["kanbanCreate", "kanbanMove", "kanbanComplete"] as const)("%s does not repeat the sprints lookup", async (field) => {
		const result = await parseTemplate();

		expect(result[field]).not.toContain("kanban/<project>/sprints/");
	});
});

describe("each guide says what its approval names", () => {
	it.each([
		[
			"kanbanCreate",
			"the title, priority, status, sprint and epic, plus blockers, related tasks and target when given",
			["A title and a priority are required.", "Show the user what the approval names: the task's title, priority, status, sprint and epic, plus its blockers, related tasks and target when given."],
		],
		[
			"kanbanMove",
			"the task, its status and target, its sprint (unchanged, or the one it joins or leaves) and its epic",
			["Propose every move first.", "The approval names the task, its status and the target, its sprint (unchanged, or the one it joins or leaves when the user named one) and its epic."],
		],
		[
			"kanbanEpic",
			"each task's status, sprint and epic",
			["Each task added or removed: name it with its status, its sprint and the epic it leaves or joins."],
		],
		[
			"kanbanComplete",
			"the task, its status, its target, its sprint (unchanged) and its epic",
			["The approval names the task, its status, its target (In Review unless the user asked for Done), its sprint (unchanged) and its epic."],
		],
		[
			"kanbanManage",
			"the task, its status and target, its sprint (unchanged, or the one it joins or leaves) and its epic",
			["The approval names the task, its status and target, its sprint (unchanged, or the one it joins or leaves) and its epic."],
		],
		[
			"kanbanWork",
			"the task's status, sprint (or none) and epic (or none)",
			["The plan names the task's status, sprint (or none) and epic (or none): activating it sets its status to In Progress and leaves its sprint and epic as they are."],
		],
		[
			"kanbanPlanSprint",
			"each task's status, the sprint it leaves, the one it joins and its epic",
			["Show the sprint's name, goal and dates, then every task it gains or loses, with its status, the sprint it leaves, the one it joins, and its epic."],
		],
		[
			"kanbanStartSprint",
			"each task that goes to Todo, with its epic",
			["Show the sprint's name, goal and dates and every task that goes to Todo, with its epic."],
		],
		[
			"kanbanCloseSprint",
			"each unfinished task with its status, sprint and epic, and each Done task going to Archived, with its epic",
			[
				"Show every unfinished task with its status, the sprint it joins (or none) and its epic, and every Done task going to Archived, with its epic.",
				"Propose the archive with every task's status, the sprint it joins (or none) and its epic.",
			],
		],
	] as const)("%s names %s", async (field, _rule, anchors) => {
		const result = await parseTemplate();

		for (const anchor of anchors) expect(result[field]).toContain(anchor);
	});

	it("Move never changes a task's sprint on its own", async () => {
		const result = await parseTemplate();

		expect(result.kanbanMove).toContain("A move never changes the task's sprint on its own.");
	});

	it("Move no longer waives the yes for a move within the board", async () => {
		const result = await parseTemplate();

		expect(result.kanbanMove).not.toContain("needs no extra yes");
	});
});

describe("return-format and gate anchors live in the guide that owns them", () => {
	it.each([
		["kanbanCreate", ["CREATED:", "PROJECT_NOTE: none", "omit the `Related:` line"]],
		[
			"kanbanWork",
			[
				"MODE: DIRECT",
				"MODE: TABLE",
				"MODE: NO_TASKS",
				"MODE: NO_PROJECT",
				"MISMATCHES:",
				"**Find the active sprints.** List `kanban/<project>/sprints/` (none yet if the folder is missing)",
				"ACTIVE_SPRINTS: <names or none>",
				"Hard stop. Do not activate the task or write code until the user approves the plan.",
				"DONE (resumed)",
				"VERDICT: LGTM | CHANGES_REQUESTED | NEEDS_DISCUSSION",
				"run the [[kanban/guide/stash|Stash]] operation",
			],
		],
		["kanbanManage", ["## Step 3 — Check the cleanup rules", "[[kanban/kanban|Kanban]]"]],
		[
			"kanbanReview",
			["**Verdict:** LGTM | Changes Requested | Needs Discussion", "INVESTIGATION:", "SUMMARY:", "Do NOT commit"],
		],
	] as const)("%s contains its anchors", async (field, anchors) => {
		const result = await parseTemplate();

		for (const anchor of anchors) expect(result[field]).toContain(anchor);
	});

	it("kanbanStash keeps the entry format unpromoted inside its fence", async () => {
		const result = await parseTemplate();

		const fenced = result.kanbanStash.split("```markdown")[1] ?? "";
		expect(fenced).toContain("\n## Stash\n");
		expect(fenced).toContain("### <YYYY-MM-DD HH:MM>");
	});
});

describe("every kanban section is project-neutral and standalone", () => {
	it.each(KANBAN_FIELDS)("%s carries no project-specific token", async (field) => {
		const result = await parseTemplate();

		for (const token of PROJECT_SPECIFIC_TOKENS) expect(result[field].toLowerCase()).not.toContain(token);
	});

	it.each(KANBAN_FIELDS)("%s works in non-AIDE projects: no aide_brain, no .aide/, no orientation reference", async (field) => {
		const result = await parseTemplate();

		expect(result[field]).not.toContain("aide_brain");
		expect(result[field]).not.toContain(".aide/");
		expect(result[field]).not.toMatch(/orientation/i);
	});

	it.each(["orientation", ...KANBAN_FIELDS] as const)("%s never names the retired board file", async (field) => {
		const result = await parseTemplate();

		expect(result[field]).not.toContain("kanban/board.md");
	});

	it.each(["orientation", ...KANBAN_FIELDS] as const)("%s names no roadmap note and no ranking", async (field) => {
		const result = await parseTemplate();

		expect(result[field]).not.toContain("roadmap.md");
		expect(result[field]).not.toMatch(/\brank(ed|ing|s)?\b/i);
	});

	it.each([
		[
			"kanbanCreate",
			["Without one, `STATUS` is `backlog`.", "`kanban/<project>/tasks/<slug>.md`", "STATUS: <status>"],
		],
		[
			"kanbanWork",
			[
				"look for it in `kanban/<project>/tasks/`",
				"list `kanban/<project>/tasks/` (a missing folder is empty)",
				"The file never moves.",
				"Set `status: in-progress`.",
			],
		],
		["kanbanMove", ["Read `kanban/<project>/tasks/<slug>.md`.", "The file stays where it is."]],
		["kanbanComplete", ["Read `kanban/<project>/tasks/<slug>.md`.", "The file stays where it is."]],
		[
			"kanbanManage",
			[
				"list `kanban/<project>/tasks/`",
				"No task file moves, except to another project's `tasks/` for a `project-field` fix.",
			],
		],
		["kanbanStash", ["Read `kanban/<project>/tasks/<slug>.md`, whatever its status"]],
		[
			"kanbanStartSprint",
			["List `kanban/<project>/tasks/` and collect every task whose `sprint` is this sprint and whose `status` is `backlog`."],
		],
	] as const)("%s reads and writes tasks only in the tasks folder", async (field, paths) => {
		const result = await parseTemplate();

		for (const path of paths) expect(result[field]).toContain(path);
	});

	it.each(["orientation", "config", ...KANBAN_FIELDS] as const)("%s names no folder-board path", async (field) => {
		const result = await parseTemplate();
		const text = result[field];

		expect(text).not.toContain("kanban/<project>/board");
		expect(text).not.toContain("`board/`");
		expect(text).not.toContain("`backlog/`");
		expect(text).not.toContain("`archive/`");
		expect(text).not.toContain("kanban/<project>/<folder>/");
		expect(text).not.toContain("blocked-by");
		expect(text).not.toMatch(/kanban\/<project>\/(todo|in-progress|in-review|done)\b/);
		expect(text).not.toMatch(/`(todo|in-progress|in-review|done)\//);
		expect(text).not.toMatch(/\(in (todo|in-progress|in-review|done)\/\)/);
		expect(text).not.toMatch(/old layout|earlier layout/i);
	});

	it.each(["kanbanPlanSprint", "kanbanCloseSprint", "kanbanEpic"] as const)("%s lists no task links in a sprint or epic note", async (field) => {
		const result = await parseTemplate();

		expect(result[field]).not.toMatch(/^\s*- \[\[/m);
	});

	it.each(KANBAN_FIELDS)("%s has no feature-linking section and no feature field", async (field) => {
		const result = await parseTemplate();

		expect(result[field]).not.toContain("## Link a Task to a Feature");
		expect(result[field]).not.toContain("feature:");
	});
});

describe("orientation points at the task folders and the kanban index", () => {
	it("keeps the exact kanban pointer second and ends with the projects paragraph", async () => {
		const result = await parseTemplate();

		const paragraphs = result.orientation.trim().split("\n\n");
		expect(paragraphs[1]).toBe(ORIENTATION_POINTER);
		expect(paragraphs[paragraphs.length - 1]).toBe(ORIENTATION_PROJECTS);
	});

	it("names the tasks folder and the status field, and no folder-board vocabulary", async () => {
		const result = await parseTemplate();

		expect(result.orientation).toContain("`tasks/`");
		expect(result.orientation).toContain("`status`");
		expect(result.orientation).not.toContain("board columns");
		expect(result.orientation).not.toContain("the backlog");
		expect(result.orientation).not.toContain("the archive");
	});

	it("names kanban/kanban.md and neither retired path", async () => {
		const result = await parseTemplate();

		expect(result.orientation).toContain("kanban/kanban.md");
		expect(result.orientation).toContain("kanban/<project>/");
		expect(result.orientation).not.toContain("kanban/board.md");
		expect(result.orientation).not.toContain("kanban/work-kanban.md");
	});

	it("keeps exactly three paragraphs", async () => {
		const result = await parseTemplate();

		expect(result.orientation.trim().split("\n\n")).toHaveLength(3);
	});

	it.each(["projects/projects.md", "projects/guide/project-note.md", "machine id"])("names %s", async (anchor) => {
		const result = await parseTemplate();

		expect(result.orientation).toContain(anchor);
	});
});

describe("projectsHub section seeds the projects index", () => {
	it("has the frontmatter title Projects and tags projects and hub", async () => {
		const result = await parseTemplate();

		expect(readFrontmatter(result.projectsHub)).toBe("title: Projects\ntags:\n  - projects\n  - hub");
	});

	it("opens its body with the '# Projects' title", async () => {
		const result = await parseTemplate();

		expect(readBody(result.projectsHub).startsWith("# Projects\n")).toBe(true);
	});

	it("links the project-note guide", async () => {
		const result = await parseTemplate();

		expect(result.projectsHub).toContain("[[projects/guide/project-note|");
	});

	it("ends with the empty '## Projects' list heading", async () => {
		const result = await parseTemplate();

		expect(result.projectsHub).toMatch(/\n## Projects\n+$/);
	});
});

describe("projectNote section ships the project-note guide", () => {
	const FIELD_KEYS = ["title", "description", "status", "tags", "stack", "packages", "url", "repo", "folder", "kanban", "system", "created", "updated"];

	/** The text of the guide's `## Frontmatter` section, up to the next `## ` heading. */
	function frontmatterSection(guide: string): string {
		return guide.split("\n## Frontmatter\n")[1]?.split("\n## ")[0] ?? "";
	}

	/** The text of the guide's `## Machine Folders` section, up to the next `## ` heading. */
	function machineFoldersSection(guide: string): string {
		return guide.split("\n## Machine Folders\n")[1]?.split("\n## ")[0] ?? "";
	}

	it("has the frontmatter tags projects and guide", async () => {
		const result = await parseTemplate();

		expect(readFrontmatter(result.projectNote)).toBe("tags:\n  - projects\n  - guide");
	});

	it("opens its body with the '# Project Note' title", async () => {
		const result = await parseTemplate();

		expect(readBody(result.projectNote).startsWith("# Project Note\n")).toBe(true);
	});

	it("has its eight sections, in order", async () => {
		const result = await parseTemplate();

		expect(extractOutline(readBody(result.projectNote)).filter((heading) => heading.startsWith("## "))).toEqual([
			"## Where the Note Lives",
			"## Frontmatter",
			"## The System Field",
			"## Machine Folders",
			"## Body",
			"## Updating a Note",
			"## The Hub Line",
			"## Tools",
		]);
	});

	it.each(FIELD_KEYS)("names the field %s in the Frontmatter section", async (key) => {
		const result = await parseTemplate();

		expect(frontmatterSection(result.projectNote)).toContain(`\`${key}\``);
	});

	it.each(["machine id", "[[projects/projects|Projects]]", "type: root", "type: component", "mcp__brain__write_note", "mcp__brain__patch_note"])(
		"contains %s",
		async (anchor) => {
			const result = await parseTemplate();

			expect(result.projectNote).toContain(anchor);
		},
	);

	it("shows a yaml example with every field and a folder map of exactly one machine", async () => {
		const result = await parseTemplate();
		const example = result.projectNote.split("```yaml\n")[1]?.split("\n```")[0] ?? "";
		const parsed = parseYaml(example) as Record<string, unknown>;

		expect(Object.keys(parsed)).toEqual(FIELD_KEYS);
		expect(Object.keys(parsed.folder as Record<string, unknown>)).toHaveLength(1);
	});

	it.each([
		"The id comes only from AIDE",
		"write no folder entry at all",
		"never make up an id",
		"never ask the user for one",
		"`aide_upgrade`",
		"`aide_init`",
	])("tells the agent with no machine id: %s", async (anchor) => {
		const result = await parseTemplate();

		expect(machineFoldersSection(result.projectNote)).toContain(anchor);
	});
});

describe("config section offers a consented overwrite of an outdated kanban seed", () => {
	it("names the seedText preview call and its three outcomes", async () => {
		const result = await parseTemplate();

		expect(result.config).toContain("seedText");
		expect(result.config).toContain("seed-change");
		expect(result.config).toContain("seed-current");
		expect(result.config).toContain("seed-customized");
	});

	it("never rewrites a present seed unasked and asks one note at a time with Overwrite / Keep mine", async () => {
		const result = await parseTemplate();

		expect(result.config).toContain("A present seed is never rewritten unasked.");
		expect(result.config).toContain("AskUserQuestion");
		expect(result.config).toContain("Overwrite / Keep mine");
		expect(result.config).toContain("one note at a time");
	});

	it("reports seeded, updated and already present in the completion summary", async () => {
		const result = await parseTemplate();

		expect(result.config).toContain("seeded, updated or already present");
	});
});

describe("config section seeds frontmatter-bearing sections correctly", () => {
	it("tells the agent to split a leading frontmatter block into the tool's frontmatter argument", async () => {
		const result = await parseTemplate();

		expect(result.config).toContain("pass that block's fields as the tool's `frontmatter` argument");
	});

	it("still names no seed path", async () => {
		const result = await parseTemplate();

		for (const entry of brainContract) if (entry.role === "seed") expect(result.config).not.toContain(entry.seedPath);
	});
});

describe("researchRubric section ships the research rubric", () => {
	const DIMENSIONS: ReadonlyArray<[string, number]> = [
		["Source Quality", 20],
		["Source Diversity", 10],
		["Recency", 15],
		["Corroboration", 15],
		["Evidence-to-Claim Ratio", 15],
		["Counterargument Coverage", 10],
		["Specificity", 10],
		["Actionability", 5],
	];

	it("carries the seed exactly, as one newline-terminated block", async () => {
		const result = await parseTemplate();

		expect(result.researchRubric).toBe("\n\n" + researchRubricSeed + "\n");
		expect(researchRubricSeed.endsWith("\n")).toBe(true);
		expect(researchRubricSeed.endsWith("\n\n")).toBe(false);
	});

	it("opens with a frontmatter block tagged research and rubric", async () => {
		const result = await parseTemplate();

		expect(readFrontmatter(result.researchRubric)).toBe("tags:\n  - research\n  - rubric");
		expect(readBody(result.researchRubric).startsWith("# Research Rubric\n")).toBe(true);
	});

	it.each(DIMENSIONS)("names the %s dimension at %i%%", async (name, weight) => {
		const result = await parseTemplate();

		expect(result.researchRubric).toMatch(new RegExp(`^### \\d\\. ${name} — ${weight}%$`, "m"));
	});

	it("weights the eight dimensions to 100", async () => {
		const result = await parseTemplate();
		const weights = [...result.researchRubric.matchAll(/^### \d\. .+ — (\d+)%$/gm)].map((match) => Number(match[1]));

		expect(weights).toHaveLength(8);
		expect(weights.reduce((sum, weight) => sum + weight, 0)).toBe(100);
	});

	it("states the tiers: trusted at 7.5, usable from 5.0, draft below 5.0", async () => {
		const result = await parseTemplate();

		expect(result.researchRubric).toContain("- **≥ 7.5** → **trusted**.");
		expect(result.researchRubric).toContain("- **5.0 – 7.4** → **usable**.");
		expect(result.researchRubric).toContain("- **< 5.0** → **draft**.");
	});

	it.each(["aide-research-scorer", "aide-research-auditor", "aide-domain-expert"])("names the %s agent", async (agent) => {
		const result = await parseTemplate();

		expect(result.researchRubric).toContain(`\`${agent}\``);
	});

	it("says the auditor does not re-score and that re-scoring follows a re-gather", async () => {
		const result = await parseTemplate();
		const freshness = result.researchRubric.split("## Freshness and Re-scoring")[1]?.split("\n## ")[0] ?? "";

		expect(freshness).toContain("The auditor never re-scores and never edits Findings.");
		expect(freshness).toContain("Re-scoring happens only after a re-gather");
		expect(freshness).toContain("`aide-domain-expert` gathers the note again, then `aide-research-scorer` scores it afresh.");
		expect(freshness).toContain("one tier down, the confidence down by 1.0 and a dated audit line in Counterpoints");
		expect(freshness).toContain("a rubric change applies from the next score");
	});

	it("points at the research index and the note template by path", async () => {
		const result = await parseTemplate();
		const related = result.researchRubric.split("## Related")[1] ?? "";

		expect(related).toContain("`research/research.md`");
		expect(related).toContain("`research/template.md`");
	});
});

describe("researchTemplate section ships the research note template", () => {
	it("carries the seed exactly, as one newline-terminated block", async () => {
		const result = await parseTemplate();

		expect(result.researchTemplate).toBe("\n\n" + researchTemplateSeed + "\n");
		expect(researchTemplateSeed.endsWith("\n")).toBe(true);
		expect(researchTemplateSeed.endsWith("\n\n")).toBe(false);
	});

	it("opens with a frontmatter block tagged research and template", async () => {
		const result = await parseTemplate();

		expect(readFrontmatter(result.researchTemplate)).toBe("tags:\n  - research\n  - template");
		expect(readBody(result.researchTemplate).startsWith("# Research Template\n")).toBe(true);
	});

	it("shows the note frontmatter: status values, domain, freshness, the eight score keys, confidence, tier and consumed_by", async () => {
		const result = await parseTemplate();
		const example = result.researchTemplate.split("```yaml\n")[1]?.split("\n```")[0] ?? "";

		expect(example).toContain("status: draft  # draft | gathering | gathered | scoring | scored");
		expect(example).toContain("domain: {{domain}}");
		expect(example).toContain("freshness_days: 365");
		expect(example).toContain("scores:\n");
		for (const key of [
			"source_quality",
			"source_diversity",
			"recency",
			"corroboration",
			"evidence_ratio",
			"counter_coverage",
			"specificity",
			"actionability",
			"confidence",
		])
			expect(example).toContain(`  ${key}:`);
		expect(example).toContain("\ntier:");
		expect(example).toContain("consumed_by: []             # optional: the specs, projects or documents that cite this note");
	});

	it.each(["Questions", "Findings", "Counterpoints", "Sources", "Confidence Rationale", "Related"])("has the %s body section", async (heading) => {
		const result = await parseTemplate();

		expect(result.researchTemplate).toMatch(new RegExp(`^### ${heading}$`, "m"));
	});

	it.each(["Primary", "Secondary", "Expert", "Community", "Anecdote"])("lists the %s source label", async (label) => {
		const result = await parseTemplate();

		expect(result.researchTemplate).toContain(`\`${label}\` (`);
	});

	it.each(["aide-domain-expert", "aide-research-scorer"])("names the %s agent", async (agent) => {
		const result = await parseTemplate();

		expect(result.researchTemplate).toContain(`\`${agent}\``);
	});

	it("says the auditor re-checks sources and never re-scores", async () => {
		const result = await parseTemplate();

		expect(result.researchTemplate).toContain("`aide-research-auditor` re-checks a note's sources once `now - updated > freshness_days`; it never re-scores.");
	});
});

describe("the research seed sections carry no vault-specific reference", () => {
	it.each(["researchRubric", "researchTemplate"] as const)("%s carries no vault-specific reference", async (field) => {
		const result = await parseTemplate();
		const text = result[field];

		expect(text).not.toMatch(/`\/research\b|\/research:/);
		expect(text).not.toMatch(/\/ideas/);
		expect(text).not.toContain("research/ideas/");
		expect(text).not.toMatch(/(?<!aide-)\bresearch-(gatherer|scorer)\b/);
		expect(text).not.toMatch(/med spa/i);
		expect(text).not.toContain("[[");
		expect(text).not.toContain("mcp__");
		expect(text).not.toMatch(/Gartner|Mintel|TechCrunch/);
	});
});

// ---------------------------------------------------------------------------
// Launcher — one global launcher, config-prose version agreement
// ---------------------------------------------------------------------------

/** Parses a template emission and returns its ok result, failing the test if it does not parse. */
function parseOk(content: string) {
	const result = parseBrainAideFromString(content);
	if (result.kind !== "ok") throw new Error(`template did not parse: ${result.kind}`);
	return result;
}

describe("the template's launcher is the global mcpvault command", () => {
	it.each(["posix", "win32"] as const)("on %s: mcpServerConfig parses to the bare MCPVAULT_COMMAND with args [null]", async (platformName) => {
		const result = parseOk(await getTemplate(platformName));

		expect(result.mcpServerConfig).toEqual({ command: MCPVAULT_COMMAND, args: [null] });
	});

	it("the output is identical across platforms", async () => {
		expect(await getTemplate("posix")).toBe(await getTemplate("win32"));
	});

	it("the launcher names no package spec and no @latest", async () => {
		const content = await getTemplate();
		const frontmatter = content.slice(0, content.indexOf("\n---\n", 4));

		expect(frontmatter).not.toContain(MCPVAULT_PACKAGE);
		expect(frontmatter).not.toContain("@latest");
	});
});

describe("config section prose for the brain launch mode", () => {
	it("names the global-install check, the install offer, the npx switch offer and the absolute-path rule", async () => {
		const result = parseOk(await getTemplate());

		expect(result.config).toContain("npm ls -g @bitbonsai/mcpvault --depth=0");
		expect(result.config).toContain("npm i -g @bitbonsai/mcpvault");
		expect(result.config).toContain("offer the switch to the global command");
		expect(result.config).toContain("A global launcher given by absolute path is valid");
	});

	it("no longer offers a local launch or a pin-forward", async () => {
		const result = parseOk(await getTemplate());

		expect(result.config).not.toContain("Use local launch instead");
		expect(result.config).not.toContain("offer with `AskUserQuestion` to update it to");
		expect(result.config).not.toContain("offer to move an unpinned");
	});

	it("every version the prose names equals MCPVAULT_VERSION", async () => {
		const result = parseOk(await getTemplate());

		expect(MCPVAULT_VERSION).toMatch(/^\d+\.\d+\.\d+$/);

		const proseVersions = [...result.config.matchAll(/@bitbonsai\/mcpvault@(\d+\.\d+\.\d+)/g)].map((match) => match[1]);
		const olderThan = [...result.config.matchAll(/older than `(\d+\.\d+\.\d+)`/g)].map((match) => match[1]);
		for (const version of [...proseVersions, ...olderThan]) expect(version).toBe(MCPVAULT_VERSION);
	});
});

describe("config section fills the board location", () => {
	it("names kanban.path, the one-time offer, the decline entry and the fill-source rule", async () => {
		const result = parseOk(await getTemplate());

		expect(result.config).toContain("kanban.path");
		expect(result.config).toContain("AskUserQuestion");
		expect(result.config).toContain("Not now");
		expect(result.config).toContain("Fill it only from the vault path the user gave");
	});

	it("the template still parses ok under the real parser with the section intact", async () => {
		const content = await getTemplate();

		expect(parseBrainAideFromString(content).kind).toBe("ok");
	});
});
