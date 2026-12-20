import * as z from "zod";
import consumer from "../consumer/index.js";

/**
 * The frontmatter of a subcomponent, a component under a project: it consumes surfaces and
 * provides surface items.
 */
const subcomponent = consumer
	.extend({ role: z.literal("subcomponent") })
	.meta({ id: "Subcomponent", description: "The frontmatter of a subcomponent: a component under a project that provides surfaces and consumes the surfaces and channels of others." });

export default subcomponent;
