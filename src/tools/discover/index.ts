import { z } from "zod";
import { realpath } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import scan from "@/util/scan/index.js";
import buildTree from "@/tools/discover/buildTree/index.js";
import buildAncestorChain from "./buildAncestorChain/index.js";
import findProjectRoot from "./findProjectRoot/index.js";
import renderSystem from "./renderSystem/index.js";
import { detectAnomalies, readProjectType } from "@/util/classify/index.js";
import find from "@/service/readAccess/find/index.js";
import read from "@/service/systemGraph/read/index.js";
import resolveInsideProject from "@/util/resolveInsideProject/index.js";

export const DiscoverInput = z.object({
	path: z.string().optional().describe("Subdirectory to scan (defaults to entire project)"),
});

/**
 * Map the .aide files of an app project: header, tree, and, for a path, the ancestor chain
 * and anomaly warnings. `base` is the project root the map is drawn from, `title` names the
 * project in the header, and `path` is the caller's subtree (none for the shallow map).
 */
async function mapApp({ base, path, title }: { base: string; path: string | undefined; title: string }): Promise<string> {
	const shallow = !path;
	const result = await scan(base, path, shallow);
	const { files } = result;

	if (files.length === 0) {
		return "No .aide files found." + (path ? ` (searched in ${path})` : "");
	}

	const header = `${title} — ${files.length} spec${files.length === 1 ? "" : "s"} found`;

	const tree = buildTree(files, base);

	// Only run anomaly detection and ancestor chain on deep (scoped) scans
	let ancestorChain = "";
	let warningBlock = "";
	if (!shallow) {
		ancestorChain = await buildAncestorChain(base, join(base, path));

		const anomalies = await detectAnomalies(files, base);
		if (anomalies.length > 0) {
			const lines = anomalies.map((w) => `  ${w.path} — ${w.message}`);
			warningBlock = `\n\n⚠ Warnings:\n${lines.join("\n")}`;
		}
	}

	// Build output: header + optional ancestor chain + tree + optional warnings
	// Each block separated by a blank line when present
	const parts: string[] = [header];
	if (ancestorChain) parts.push(ancestorChain);
	parts.push(tree);

	return parts.join("\n\n") + warningBlock;
}

/** Show a system documentation project's files as written, from the shared system reader, for the part `target` names. */
async function systemView({ base, target, title }: { base: string; target: string; title: string }): Promise<string> {
	const { data, error } = await read({ root: base });
	if (error) return `Could not read the system project at ${base}: ${error.details.en}`;
	return renderSystem({ reading: data, target, title });
}

/** Map an allowed folder outside the project, read-only, from the root of the project the target is in. */
async function viewOutside({ root, path, folder, label }: { root: string; path: string; folder: string; label: string }): Promise<string> {
	const target = await realpath(resolve(root, path));
	const base = await findProjectRoot({ folder, target });
	const rel = relative(base, target).split(sep).join("/") || ".";
	const suffix = ` — read-only, allowed as ${label}`;

	if ((await readProjectType({ root: base })) === "system") {
		return systemView({ base, target: rel, title: `${basename(base)} system project${suffix}` });
	}
	return mapApp({ base, path: rel, title: `${basename(base)} project${suffix}` });
}

/**
 * Ask whether a path outside the project may be read, before anything says whether it exists.
 * Returns the refusal or check-failure text, or the allow (`folder` and `entry`) that holds the path.
 */
async function askAccess({ root, path }: { root: string; path: string }) {
	const { data, error } = await find({ path: resolve(root, path) });
	if (error) return `Could not check whether ${path} may be read: ${error.details.en}`;
	if (!data.allowed) {
		return `Not allowed: ${path} is outside this project, and no folder this session allowed holds it. If the work needs it, allow its folder with aide_allow_path_read first.`;
	}
	return data;
}

/**
 * Scan for .aide files and return a progressive disclosure tree map.
 *
 * Without a path: shallow scan of the entire project — returns file locations,
 * type tags and each spec's one-line description, with a plan or todo tag
 * carrying its status. Only a bounded head of each file is read. This is the
 * project map the agent uses to understand where specs live.
 *
 * With a path: deep scan of that subtree — includes summaries extracted from
 * file content, plus anomaly warnings. This is how the agent drills into the
 * area it's working on.
 *
 * In a system documentation project the reply is instead every system and component file as
 * written, each under its key path (or one component's folder), followed by the files the shared
 * system reader finds broken. A path outside the project is mapped read-only, from the root of the
 * project it is in, only when it lies in a folder this session allowed; any other outside path,
 * whether or not it exists, is refused with a readable message, and a failed check is named. A path
 * that does not exist inside the project or inside an allowed folder is "Path not found". The system
 * lines above the root are not yet shown.
 */
export default async function discover(root: string, path?: string): Promise<string> {
	const title = `${basename(root)} project`;
	const systemTitle = `${basename(root)} system project`;

	if (!path) {
		if ((await readProjectType({ root })) === "system") return systemView({ base: root, target: ".", title: systemTitle });
		return mapApp({ base: root, path: undefined, title });
	}

	const where = await resolveInsideProject({ root, path });

	if (where.kind === "ok") {
		if ((await readProjectType({ root })) === "system") return systemView({ base: root, target: where.rel, title: systemTitle });
		return mapApp({ base: root, path, title });
	}

	if (where.kind === "missing" && where.location !== null) return `Path not found: ${path}`;

	const access = await askAccess({ root, path });
	if (typeof access === "string") return access;
	if (where.kind === "missing") return `Path not found: ${path}`;

	return viewOutside({ root, path, folder: access.folder, label: access.entry.label });
}
