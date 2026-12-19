import * as z from "zod";
import systemIntentSchema from "./systemIntent/index.js";
import graphComponentSchema from "./component/index.js";
import componentConsumeSchema from "./consume/index.js";
import faultSchema from "./fault/index.js";

/**
 * The component graph: the shape of what the system reader returns, built from the format's schemas.
 * `system` is the system intent (null when the project has no system file), `components` the components
 * found, `consumes` every consumes entry resolved, and `faults` every rule broken. Any graph can be
 * checked against it with `safeParse`. It checks shape only, never order, uniqueness or resolution:
 * those are the reader's rules.
 */
const componentGraphSchema = z.strictObject({
	system: systemIntentSchema.nullable(),
	components: z.array(graphComponentSchema),
	consumes: z.array(componentConsumeSchema),
	faults: z.array(faultSchema),
});

export default componentGraphSchema;
