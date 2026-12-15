import type { AideFile } from "@/types/index.js";
import { basename } from "node:path";

/** Sort priority for file types: the spec that defines a folder's scope comes first (system above component above intent), then research, plan, then todo. */
const TYPE_ORDER = { system: 0, component: 1, intent: 2, research: 3, plan: 4, todo: 5 } as const;

/** Group files by their parent directory path. */
function groupByDir(files: AideFile[]): Map<string, AideFile[]> {
	const groups = new Map<string, AideFile[]>();
	for (const file of files) {
		const parts = file.relativePath.split("/");
		const dir = parts.slice(0, -1).join("/") || ".";
		const group = groups.get(dir) ?? [];
		group.push(file);
		groups.set(dir, group);
	}
	return groups;
}

/** Sort files within a directory by type priority, then by name. */
function sortFiles(files: AideFile[]): AideFile[] {
	return [...files].sort((a, b) => {
		const typeA = TYPE_ORDER[a.type];
		const typeB = TYPE_ORDER[b.type];
		if (typeA !== typeB) return typeA - typeB;
		return basename(a.relativePath).localeCompare(basename(b.relativePath));
	});
}

/** Build the bracketed type tag; only a proposed intent, system or component spec, or a plan or todo with a workStatus, carries a status inside it. */
function tagFor(file: AideFile): string {
	if ((file.type === "plan" || file.type === "todo") && file.workStatus) {
		return `[${file.type}: ${file.workStatus}]`;
	}
	const isSpec = file.type === "intent" || file.type === "system" || file.type === "component";
	if (isSpec && file.approval === "proposed") return `[${file.type}: proposed]`;
	return `[${file.type}]`;
}

/**
 * Build a progressive disclosure tree string from discovered .aide files.
 * Collapses directories with no .aide files. Each entry shows:
 * - Relative path with tree-drawing characters
 * - File type tag in brackets: [system], [component], [intent], [research],
 *   [plan], [todo]; a plan or todo that carries a workStatus shows it inside the
 *   tag, e.g. [plan: approved], and a system, component or intent spec awaiting
 *   approval reads [<type>: proposed] (approved, unreadable and unknown
 *   approvals stay [<type>])
 * - The description for every kind except plan and todo, which show their
 *   checkbox summary
 */
export default function buildTree(files: AideFile[], root: string): string {
	if (files.length === 0) return "";

	const groups = groupByDir(files);
	const sortedDirs = [...groups.keys()].sort();

	const lines: string[] = [];

	for (let d = 0; d < sortedDirs.length; d++) {
		const dir = sortedDirs[d];
		const dirFiles = sortFiles(groups.get(dir)!);

		// Directory header
		lines.push(`${dir}/`);

		for (let f = 0; f < dirFiles.length; f++) {
			const file = dirFiles[f];
			const isLastFile = f === dirFiles.length - 1;
			const connector = isLastFile ? "└──" : "├──";
			const name = basename(file.relativePath);
			const tag = tagFor(file);
			const label =
				file.type === "plan" || file.type === "todo"
					? file.summary || ""
					: file.description || "";
			const summary = label ? ` — ${label}` : "";
			const parseWarn = file.parseError ? ` ⚠ YAML parse error: ${file.parseError}` : "";
			lines.push(`  ${connector} ${name} ${tag}${summary}${parseWarn}`);
		}

		if (d < sortedDirs.length - 1) lines.push("");
	}

	return lines.join("\n");
}
