import * as z from "zod";
import key from "../shared/key/index.js";
import text from "../shared/text/index.js";

/**
 * The frontmatter of `system.aide`: the system key, its readable name, a description and the
 * intent, all required and in that order. Anything else (scope, approval, outcomes, version,
 * alignment) is an unknown key and is refused. The body is not checked here. It carries no id
 * because the schema generator names the root.
 */
const system = z.strictObject({
	key,
	name: text,
	description: text,
	intent: text,
});

export default system;
