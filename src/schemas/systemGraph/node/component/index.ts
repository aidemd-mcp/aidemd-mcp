import * as z from "zod";
import node from "../index.js";
import project from "../../component/project/index.js";
import subcomponent from "../../component/subcomponent/index.js";
import queue from "../../component/queue/index.js";

/**
 * A component of the graph: a node carrying every field of its component.aide frontmatter, as a union
 * on `role`. Each variant extends the node from the frontmatter role's `.shape`, never from the
 * schema itself, so no id is carried over.
 */
const componentNode = z.discriminatedUnion("role", [
	node.extend(project.shape),
	node.extend(subcomponent.shape),
	node.extend(queue.shape),
]);

export default componentNode;
