import * as z from "zod";
import nameSchema from "../../name/index.js";
import surfaceReferenceSchema from "../../surfaceReference/index.js";
import textSchema from "../../../shared/text/index.js";

/**
 * One consumes entry of a component page, resolved: the `consumer` component path, the `reference` as
 * written, the `provider` component path and `surface` name it splits into at its last `/surface/`, and
 * the `resolution`: `resolved` when a provided surface answered it, `unresolved` when none did,
 * `provider-invalid` when the provider exists but its page failed the format.
 */
const componentConsumeSchema = z.strictObject({
	consumer: textSchema,
	reference: surfaceReferenceSchema,
	provider: textSchema,
	surface: nameSchema,
	resolution: z.enum(["resolved", "unresolved", "provider-invalid"]),
});

export default componentConsumeSchema;
