import * as z from "zod";
import textSchema from "../../../shared/text/index.js";
import surfaceReferenceSchema from "../../surfaceReference/index.js";
import faultRuleSchema from "./rule/index.js";

/**
 * One fault the system reader found: the project-relative POSIX `file` it is about, the `rule` broken,
 * and a `message` saying why. `field` is a dotted path into the frontmatter (`provides.0.auth`),
 * `component` the component path the fault is about, and `surface` the dangling reference of an
 * unresolved consume. Which rule carries which optional field is the reader's reporting rule, not the format's.
 */
const faultSchema = z.strictObject({
	file: textSchema,
	rule: faultRuleSchema,
	message: textSchema,
	field: textSchema.optional(),
	component: textSchema.optional(),
	surface: surfaceReferenceSchema.optional(),
});

export default faultSchema;
