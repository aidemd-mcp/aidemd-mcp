import * as z from "zod";
import nameSchema from "../name/index.js";
import textSchema from "../../shared/text/index.js";

/**
 * The frontmatter of the system document (system.aide): the scope it covers, whether it is approved,
 * the system's plain name, what the system is and the intent it serves. All five fields are required;
 * anything else (outcomes, version, alignment, references) is an unknown key. The body is not checked here.
 */
const documentSchema = z.strictObject({
	scope: textSchema,
	approval: z.enum(["proposed", "approved"]),
	name: nameSchema,
	description: textSchema,
	intent: textSchema,
});

export default documentSchema;
