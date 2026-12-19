import * as z from "zod";
import componentSchema from "../../component/index.js";
import textSchema from "../../../shared/text/index.js";

/**
 * One component of the graph: its component `path` (`aidemd-supervisor/bridge`, written without the
 * `component/` segments), the `parent` path one rung up (null at the top), the project-relative POSIX
 * `file` of its page and the `page` frontmatter (null when it breaks the format; the file's faults say why).
 * Paths are only required non-empty: the reader keeps a path as written when a folder name breaks the
 * name rule and reports an `invalid-folder-name` fault instead, so such a graph must still validate.
 */
const graphComponentSchema = z.strictObject({
	path: textSchema,
	parent: textSchema.nullable(),
	file: textSchema,
	page: componentSchema.nullable(),
});

export default graphComponentSchema;
