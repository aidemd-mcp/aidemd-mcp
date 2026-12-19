import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { documentSchema } from "@/schemas/systemGraph/legacy/index.js";
import type { Fault, SystemIntent } from "@/types/systemGraph/legacy/index.js";
import checkFrontmatter from "../shared/checkFrontmatter/index.js";
import isFileError from "../shared/isFileError/index.js";
import splitDocument from "../shared/splitDocument/index.js";
import judgeBody from "./judgeBody/index.js";

const FILE = ".aide/system.aide";

/** The system file as read, or null when it could not be read, and every fault found in it. */
export type ReadSystem = { system: SystemIntent | null; faults: Fault[] };

/**
 * Reads `.aide/system.aide` under `root`: its frontmatter is checked with `documentSchema` and its body
 * with `judgeBody`, both always run. A file that cannot be read (a filesystem failure) is one
 * `unreadable` fault with `system: null`, so the components can still be read; any other rejection is
 * rethrown untouched. A file with no frontmatter block or bad YAML gets that one fault and no body faults.
 */
export default async function readSystem({ root }: { root: string }): Promise<ReadSystem> {
	let content: string;
	try {
		content = await readFile(join(root, FILE), "utf8");
	} catch (err) {
		if (!isFileError(err)) throw err;
		return {
			system: null,
			faults: [{ file: FILE, rule: "unreadable", message: `The file could not be read (${err.code}).` }],
		};
	}

	const split = splitDocument({ content });
	if (split.kind === "no-frontmatter") {
		return {
			system: { file: FILE, document: null, interactionSequences: [] },
			faults: [{ file: FILE, rule: "no-frontmatter", message: "The file has no frontmatter block between --- lines." }],
		};
	}
	if (split.kind === "syntax") {
		const message = split.message === "The frontmatter is not a mapping of fields." ? split.message : `The frontmatter is not valid YAML: ${split.message}`;
		return {
			system: { file: FILE, document: null, interactionSequences: [] },
			faults: [{ file: FILE, rule: "frontmatter-syntax", message }],
		};
	}

	const checked = checkFrontmatter({ schema: documentSchema, frontmatter: split.frontmatter, file: FILE });
	const body = judgeBody({ file: FILE, body: split.body });
	return {
		system: {
			file: FILE,
			document: checked.kind === "valid" ? checked.value : null,
			interactionSequences: body.interactionSequences,
		},
		faults: [...(checked.kind === "invalid" ? checked.faults : []), ...body.faults],
	};
}
