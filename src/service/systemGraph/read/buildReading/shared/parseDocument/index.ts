import type * as z from "zod";
import type { FormatProblem, ParsedDocument, SourceFile } from "@/types/systemGraph/read/index.js";
import checkFrontmatter from "../checkFrontmatter/index.js";
import splitDocument from "./splitDocument/index.js";

/** The message `splitDocument` gives for a block that parses but is not a mapping; it is the whole message, with no parser text to add. */
const NOT_A_MAPPING = "The frontmatter is not a mapping of fields.";

/**
 * Turns one source file into a parsed document: the file's text is split into frontmatter and body,
 * then the frontmatter is checked against the schema. A file that could not be read, has no
 * frontmatter block or has frontmatter that is not a YAML mapping is exactly one problem, with
 * `value`, `raw` and `body` all null. Otherwise `raw` and `body` are set, and `value` is the schema's
 * output, or null with the schema's problems when the frontmatter breaks the format. Pure: it never
 * touches the disk.
 */
export default function parseDocument<S extends z.ZodType>({
	source,
	schema,
}: {
	source: SourceFile;
	schema: S;
}): ParsedDocument<z.output<S>> {
	if ("unreadable" in source) {
		return unparsed({ rule: "unreadable-file", message: `The file could not be read (${source.unreadable}).` });
	}

	const split = splitDocument({ content: source.text });
	if (split.kind === "no-frontmatter") {
		return unparsed({ rule: "no-frontmatter", message: "The file has no frontmatter block between --- lines." });
	}
	if (split.kind === "syntax") {
		const message = split.message === NOT_A_MAPPING ? NOT_A_MAPPING : `The frontmatter is not valid YAML: ${split.message}`;
		return unparsed({ rule: "invalid-yaml", message });
	}

	const checked = checkFrontmatter({ schema, frontmatter: split.frontmatter });
	if (checked.kind === "invalid") {
		return { value: null, raw: split.frontmatter, body: split.body, problems: checked.problems };
	}
	return { value: checked.value, raw: split.frontmatter, body: split.body, problems: [] };
}

/** A document nothing could be read from: one problem, and no value, mapping or body. */
function unparsed(problem: FormatProblem): ParsedDocument<never> {
	return { value: null, raw: null, body: null, problems: [problem] };
}
