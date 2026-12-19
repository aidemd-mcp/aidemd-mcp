import * as z from "zod";
import project from "./project/index.js";
import queue from "./queue/index.js";
import subcomponent from "./subcomponent/index.js";

/**
 * The frontmatter of `component.aide`: a union on `type` of project, subcomponent and queue.
 * It carries no id because the schema generator names the root.
 */
const component = z.discriminatedUnion("type", [
	project,
	subcomponent,
	queue,
]);

export default component;
