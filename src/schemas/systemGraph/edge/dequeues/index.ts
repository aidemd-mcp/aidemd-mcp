import * as z from "zod";
import edgeBase from "../base/index.js";
import providesReference from "../../component/provides/reference/index.js";

/**
 * An indirect edge from a component to a provides item it takes work from. The source is the
 * component whose file holds the item, the target is the item's provides reference, and it must be a
 * channel. Telling a channel from a surface is the reader's check.
 */
const dequeuesEdge = edgeBase.extend({
	target: providesReference,
	relation: z.literal("dequeues"),
});

export default dequeuesEdge;
