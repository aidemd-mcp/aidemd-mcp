import * as z from "zod";
import authSchema from "../../component/provides/auth/method/index.js";
import kindSchema from "../kind/index.js";
import nameSchema from "../name/index.js";
import textSchema from "../../shared/text/index.js";

/**
 * One surface a component provides: its name, what it is for, its kind, how a caller proves itself
 * (one or more methods, `none` only alone) and an optional documentation link.
 */
const surfaceSchema = z.strictObject({
	name: nameSchema,
	description: textSchema,
	kind: kindSchema,
	auth: z
		.array(authSchema)
		.min(1, { message: "must name at least one authentication method" })
		.superRefine((methods, ctx) => {
			const seen = new Set<string>();
			methods.forEach((method, index) => {
				if (seen.has(method)) {
					ctx.addIssue({ code: "custom", message: `names ${method} more than once`, path: [index] });
				}
				seen.add(method);
			});
			if (methods.includes("none") && methods.length > 1) {
				ctx.addIssue({ code: "custom", message: "none cannot be combined with another authentication method" });
			}
		}),
	docs: z.url({ protocol: /^https?$/, message: "must be an http or https URL" }).optional(),
});

export default surfaceSchema;
