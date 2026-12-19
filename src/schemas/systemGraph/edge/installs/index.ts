import * as z from "zod";
import edgeBase from "../base/index.js";
import publishesReference from "../../component/publishes/reference/index.js";

/**
 * An edge from a component to a package it includes in its code. The source is the component whose
 * file holds the reference, the target is the package's publishes reference, and it must be a
 * published package. Whether the target resolves to one is the reader's check.
 */
const installsEdge = edgeBase.extend({
	target: publishesReference,
	relation: z.literal("installs"),
});

export default installsEdge;
