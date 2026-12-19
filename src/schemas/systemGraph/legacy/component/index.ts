import * as z from "zod";
import sourceSchema from "../../component/source/index.js";
import surfaceReferenceSchema from "../surfaceReference/index.js";
import surfaceSchema from "../surface/index.js";
import textSchema from "../../shared/text/index.js";

/**
 * The frontmatter of a component page (component.aide): the repository the component lives in, what it
 * is for, the surfaces of other components it consumes and the surfaces it provides. Both lists are
 * required and may be empty; a surface name may be provided once and a reference consumed once.
 */
const componentSchema = z.strictObject({
	source: sourceSchema,
	description: textSchema,
	consumes: z.array(surfaceReferenceSchema).superRefine((references, ctx) => {
		const seen = new Set<string>();
		references.forEach((reference, index) => {
			if (seen.has(reference)) {
				ctx.addIssue({ code: "custom", message: `${reference} is consumed more than once`, path: [index] });
			}
			seen.add(reference);
		});
	}),
	provides: z.array(surfaceSchema).superRefine((surfaces, ctx) => {
		const seen = new Set<string>();
		surfaces.forEach((surface, index) => {
			if (seen.has(surface.name)) {
				ctx.addIssue({ code: "custom", message: `surface ${surface.name} is provided more than once`, path: [index] });
			}
			seen.add(surface.name);
		});
	}),
});

export default componentSchema;
