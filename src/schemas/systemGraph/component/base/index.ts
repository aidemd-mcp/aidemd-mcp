import * as z from "zod";
import list from "../../shared/list/index.js";
import providesItemBase from "../provides/base/index.js";
import source from "../source/index.js";
import text from "../../shared/text/index.js";

/**
 * The base of every `component.aide` frontmatter: name, role, source, description and provides.
 * `source` is optional because a component is in the graph before its repository exists.
 * There is no `key` field because the component's folder is its key. Each role narrows `role` and
 * `provides` when it extends this; it carries no id because it never appears in a published schema.
 */
const componentBase = z.strictObject({
	name: text,
	role: z.enum(["project", "subcomponent", "queue"]),
	source: source.optional(),
	description: text,
	provides: list({ item: providesItemBase }),
});

export default componentBase;
