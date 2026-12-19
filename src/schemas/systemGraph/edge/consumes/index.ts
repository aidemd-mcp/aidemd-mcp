import * as z from "zod";
import edgeBase from "../base/index.js";
import providesReference from "../../component/provides/reference/index.js";

/**
 * A direct edge from a component to a provides item it uses. The source is the component whose file
 * holds the item, the target is the item's provides reference, and it must be a surface. Telling a
 * surface from a channel is the reader's check.
 */
const consumesEdge = edgeBase.extend({
	target: providesReference,
	relation: z.literal("consumes"),
});

export default consumesEdge;
