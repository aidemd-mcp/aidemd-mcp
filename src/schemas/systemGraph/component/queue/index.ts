import * as z from "zod";
import list from "../../shared/list/index.js";
import channel from "../provides/channel/index.js";
import componentBase from "../base/index.js";

/**
 * The frontmatter of a queue, a medium that provides channels (at least one) and nothing else:
 * strictness refuses `consumes`, `enqueues`, `dequeues`, `publishes` and `installs` on it.
 */
const queue = componentBase
	.extend({
		type: z.literal("queue"),
		provides: list({ item: channel, min: 1 }),
	})
	.meta({ id: "Queue", description: "The frontmatter of a queue: a medium that provides channels, with no consumes, enqueues, dequeues, publishes or installs." });

export default queue;
