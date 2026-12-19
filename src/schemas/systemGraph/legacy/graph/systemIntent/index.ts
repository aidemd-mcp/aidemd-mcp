import * as z from "zod";
import documentSchema from "../../document/index.js";
import textSchema from "../../../shared/text/index.js";

/**
 * The system intent the reader found: the project-relative POSIX `file` (`.aide/system.aide`), its
 * frontmatter as `document` (null when that frontmatter breaks the format; the file's faults say why) and
 * the system file's Strategy lines as `interactionSequences`, each one non-blank sequence. The list may be empty.
 */
const systemIntentSchema = z.strictObject({
	file: textSchema,
	document: documentSchema.nullable(),
	interactionSequences: z.array(textSchema),
});

export default systemIntentSchema;
