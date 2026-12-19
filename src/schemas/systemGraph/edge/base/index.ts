import * as z from "zod";
import keyPath from "../../component/keyPath/index.js";
import reference from "./reference/index.js";
import key from "../../shared/key/index.js";

/**
 * The base of every edge of the system specification graph: a source node, a target, and the relation's
 * name. It is general: any reference as target, any key as relation. Each edge narrows it.
 */
const edgeBase = z.strictObject({
	source: keyPath,
	target: reference,
	relation: key,
});

export default edgeBase;
