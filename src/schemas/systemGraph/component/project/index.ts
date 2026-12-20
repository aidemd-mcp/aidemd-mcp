import * as z from "zod";
import consumer from "../consumer/index.js";

/**
 * The frontmatter of a project component, the top level of a system: it consumes surfaces and
 * provides surface items.
 */
const project = consumer
	.extend({ role: z.literal("project") })
	.meta({ id: "Project", description: "The frontmatter of a project component: a top-level component that provides surfaces and consumes the surfaces and channels of others." });

export default project;
