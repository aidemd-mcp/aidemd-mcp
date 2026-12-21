import { z } from "zod";
import { readFile, readdir } from "node:fs/promises";
import { join, dirname, basename, relative, resolve } from "node:path";
import type { AideFile, ReadResult } from "@/types/index.js";
import find from "@/service/readAccess/find/index.js";
import { classifyFile } from "@/util/classify/index.js";
import resolveInsideProject from "@/util/resolveInsideProject/index.js";

export const ReadInput = z.object({
	path: z.string().describe("Path to the .aide file to read"),
});

/** Extract links from .aide content: [[wikilinks]], relative paths, URLs. */
function extractLinks(content: string): string[] {
	const links: string[] = [];
	const seen = new Set<string>();

	const add = (link: string) => {
		if (!seen.has(link)) {
			seen.add(link);
			links.push(link);
		}
	};

	// [[wikilinks]]
	for (const match of content.matchAll(/\[\[([^\]]+)\]\]/g)) add(`[[${match[1]}]]`);

	// Relative paths: ./something or ../something
	for (const match of content.matchAll(/(?:^|\s)(\.\.?\/[^\s),\]]+)/gm)) add(match[1]);

	// URLs
	for (const match of content.matchAll(/https?:\/\/[^\s),\]>]+/g)) add(match[0]);

	return links;
}

/**
 * Find sibling .aide files in the same directory. Inside the project a sibling is named
 * relative to `relativeTo`; outside it (`relativeTo` is `null`) by its absolute path with
 * `/` separators, so the agent can pass it straight back to aide_read.
 */
async function findSiblings(filePath: string, relativeTo: string | null): Promise<AideFile[]> {
	const dir = dirname(filePath);
	const currentName = basename(filePath);
	const siblings: AideFile[] = [];

	try {
		const entries = await readdir(dir);
		for (const name of entries) {
			if (name === currentName) continue;
			if (!name.endsWith(".aide")) continue;

			const sibPath = join(dir, name);
			const relativePath = (relativeTo === null ? sibPath : relative(relativeTo, sibPath)).split("\\").join("/");

			siblings.push({
				path: sibPath,
				relativePath,
				type: classifyFile(name),
				summary: "",
			});
		}
	} catch {
		// skip unreadable dirs
	}

	return siblings;
}

/** A result that carries only a message, for a path that cannot be read. */
function message(content: string): ReadResult {
	return { content, type: "intent", siblings: [], links: [] };
}

/** Reads the file at `resolved` with its type, siblings and links; a file that cannot be read is "Path not found". */
async function readResolved({ resolved, filePath, relativeTo }: { resolved: string; filePath: string; relativeTo: string | null }): Promise<ReadResult> {
	let content: string;
	try {
		content = await readFile(resolved, "utf-8");
	} catch {
		return message(`Path not found: ${filePath}`);
	}

	const type = classifyFile(basename(resolved));
	const siblings = await findSiblings(resolved, relativeTo);
	const links = extractLinks(content);

	return { content, type, siblings, links };
}

/**
 * Read an .aide file with context awareness.
 * Returns the file content, classified type, sibling specs in the same
 * directory, and links found in the content.
 *
 * Reads inside the project, or read-only inside a folder this session allowed
 * (asked of the shared read-access check). A path outside the project that no
 * allowed folder holds is not opened, whether or not it exists: `content` names the
 * refusal, or the failed check, and siblings and links are empty. `Path not found` is
 * the answer only for a missing path inside the project or inside an allowed folder.
 */
export default async function read(root: string, filePath: string): Promise<ReadResult> {
	const where = await resolveInsideProject({ root, path: filePath });
	if (where.kind === "ok") return readResolved({ resolved: where.abs, filePath, relativeTo: where.root });
	if (where.kind === "missing" && where.location !== null) return message(`Path not found: ${filePath}`);

	const outside = resolve(root, filePath);
	const { data, error } = await find({ path: outside });
	if (error) return message(`Could not check whether ${filePath} may be read: ${error.details.en}`);
	if (!data.allowed) {
		return message(`Not allowed: ${filePath} is outside this project, and no folder this session allowed holds it. If the work needs it, allow its folder with aide_allow_path_read first.`);
	}

	return readResolved({ resolved: outside, filePath, relativeTo: null });
}
