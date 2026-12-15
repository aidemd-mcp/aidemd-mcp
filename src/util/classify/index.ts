import { readdir, readFile } from "node:fs/promises";
import { join, dirname, basename, relative, normalize } from "node:path";
import type { AideFile, AideFileType, ValidationWarning } from "@/types/index.js";
import SKIP_DIRS from "@/util/skipDirs/index.js";
import holdsCode from "./holdsCode/index.js";
import judgeCodelessSpec from "./judgeCodelessSpec/index.js";
import readProjectType from "./readProjectType/index.js";
import findMisplacedSpecs from "./findMisplacedSpecs/index.js";

export { readProjectType };

/**
 * Classify a filename into an AideFileType based on naming conventions:
 * - `.aide` or `intent.aide` → "intent"
 * - `research.aide` → "research"
 * - `todo.aide` → "todo"
 * - `plan.aide` → "plan"
 * - `system.aide` → "system"
 * - `component.aide` → "component"
 */
export function classifyFile(filename: string): AideFileType {
	const base = basename(filename);
	if (base === "research.aide") return "research";
	if (base === "todo.aide") return "todo";
	if (base === "plan.aide") return "plan";
	if (base === "system.aide") return "system";
	if (base === "component.aide") return "component";
	return "intent";
}

/** Check if a file has 2+ relative `./` imports (orchestrator heuristic). */
async function countRelativeImports(filePath: string): Promise<number> {
	try {
		const content = await readFile(filePath, "utf-8");
		const matches = content.match(/(?:import|from)\s+["']\.\/[^"']+["']/g);
		return matches ? matches.length : 0;
	} catch {
		return 0;
	}
}

/** Check if a directory contains an orchestrator file (index.ts or index.js). */
async function findOrchestrator(dir: string): Promise<string | null> {
	try {
		const entries = await readdir(dir);
		for (const name of entries) {
			if (name === "index.ts" || name === "index.js") return join(dir, name);
		}
	} catch {
		// skip unreadable dirs
	}
	return null;
}

/** Walk the entire project from root and collect all directories containing .aide files. */
async function collectSpecDirs(dir: string, result: Set<string>): Promise<void> {
	let entries;
	try {
		entries = await readdir(dir, { withFileTypes: true });
	} catch {
		return;
	}

	const skipSet = new Set<string>(SKIP_DIRS);
	let hasSpec = false;

	for (const entry of entries) {
		if (entry.isDirectory()) {
			if (skipSet.has(entry.name)) continue;
			await collectSpecDirs(join(dir, entry.name), result);
		} else if (entry.name.endsWith(".aide")) {
			hasSpec = true;
		}
	}

	if (hasSpec) {
		result.add(normalize(dir));
	}
}

/**
 * Detect anomalies across a set of .aide files:
 * - a system or component spec out of place (misplaced spec), in either kind of project
 * - app projects only: .aide + intent.aide in the same folder (naming conflict)
 * - app projects only: research.aide without a corresponding intent spec (orphaned research)
 * - app projects only: an intent spec (.aide or intent.aide) in a folder whose tree holds no code, where code is any file but AIDE files, Markdown and dot-files; the project root intent spec in <root>/.aide is exempt. Judged by approval: any proposed spec in the folder is never reported; an unreadable approval is an orphaned spec; otherwise (approved, or none known) it is approved with no code yet
 * - app projects only: orchestrators with 3+ helper imports but no .aide (missing spec)
 *
 * A system project (one whose .aide folder holds system.aide) returns only the misplaced-spec
 * findings; in an app project they come last, after today's findings.
 */
export async function detectAnomalies(
	files: AideFile[],
	root: string,
): Promise<ValidationWarning[]> {
	// Which kind of project this is decides which findings apply
	const projectType = await readProjectType({ root });

	// Misplaced system and component specs are reported in both kinds of project
	const misplaced = findMisplacedSpecs({ files, projectType });

	// A system project has no code walks: only misplaced specs are anomalies
	if (projectType === "system") return misplaced;

	const warnings: ValidationWarning[] = [];

	// Group files by directory (using absolute path dirname)
	const byDir = new Map<string, AideFile[]>();
	for (const file of files) {
		const dir = dirname(file.path);
		const group = byDir.get(dir) ?? [];
		group.push(file);
		byDir.set(dir, group);
	}

	// Walk the entire project to collect ALL directories with .aide files,
	// independent of the (potentially scoped) files array.
	const dirsWithSpecs = new Set<string>();
	await collectSpecDirs(root, dirsWithSpecs);

	for (const [dir, dirFiles] of byDir) {
		const names = dirFiles.map((f) => basename(f.path));
		const relDir = dirFiles[0].relativePath.split("/").slice(0, -1).join("/") || ".";

		// naming-conflict: .aide + intent.aide in same folder
		if (names.includes(".aide") && names.includes("intent.aide")) {
			warnings.push({
				kind: "naming-conflict",
				path: relDir,
				message: "Both .aide and intent.aide exist. Remove .aide or rename to intent.aide.",
			});
		}

		// orphaned-research: research.aide without intent spec
		const hasResearch = names.includes("research.aide");
		const hasIntent = names.includes(".aide") || names.includes("intent.aide");
		if (hasResearch && !hasIntent) {
			warnings.push({
				kind: "orphaned-research",
				path: relDir,
				message: "research.aide exists without a corresponding intent spec.",
			});
		}

		// code-less spec: intent spec whose folder and subfolders hold no code.
		// The root intent folder is exempt, so it is checked before the walk.
		const isRootIntentFolder = normalize(dir) === normalize(join(root, ".aide"));
		if (hasIntent && !isRootIntentFolder && !(await holdsCode(dir))) {
			const specs = dirFiles.filter((f) => [".aide", "intent.aide"].includes(basename(f.path)));
			const warning = judgeCodelessSpec({ specs, path: relDir });
			if (warning) warnings.push(warning);
		}
	}

	// missing-spec: find orchestrators with 3+ relative imports but no .aide
	// Scan directories that DON'T already have specs
	await scanForMissingSpecs(root, root, dirsWithSpecs, warnings);

	// Misplaced findings go last so today's findings keep their order
	warnings.push(...misplaced);

	return warnings;
}

/** Walk the project looking for orchestrators without specs. */
async function scanForMissingSpecs(
	dir: string,
	root: string,
	dirsWithSpecs: Set<string>,
	warnings: ValidationWarning[],
): Promise<void> {
	let entries;
	try {
		entries = await readdir(dir, { withFileTypes: true });
	} catch {
		return;
	}

	const skipSet = new Set<string>(SKIP_DIRS);

	for (const entry of entries) {
		if (!entry.isDirectory()) continue;
		if (skipSet.has(entry.name)) continue;

		const subdir = normalize(join(dir, entry.name));

		// Only check dirs that don't already have specs
		if (!dirsWithSpecs.has(subdir)) {
			const orchestrator = await findOrchestrator(subdir);
			if (orchestrator) {
				const importCount = await countRelativeImports(orchestrator);
				if (importCount >= 3) {
					const relPath = relative(root, subdir).split("\\").join("/");
					warnings.push({
						kind: "missing-spec",
						path: relPath,
						message: `Orchestrator has ${importCount} helper imports but no .aide file.`,
					});
				}
			}
		}

		await scanForMissingSpecs(subdir, root, dirsWithSpecs, warnings);
	}
}
