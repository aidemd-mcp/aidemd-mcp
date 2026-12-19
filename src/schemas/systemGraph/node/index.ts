import * as z from "zod";
import keyPath from "../component/keyPath/index.js";

/**
 * A node of the system specification graph, identified by its key path (the node id of JSON Graph Format).
 */
const node = z.strictObject({ keyPath });

export default node;
