import * as z from "zod";
import consumesEdge from "./consumes/index.js";
import enqueuesEdge from "./enqueues/index.js";
import dequeuesEdge from "./dequeues/index.js";
import installsEdge from "./installs/index.js";

/**
 * An edge of the system specification graph, as a union on `relation`: `consumes`, `enqueues`,
 * `dequeues` or `installs`. `deadLettersFrom` is not an edge.
 */
const edge = z.discriminatedUnion("relation", [consumesEdge, enqueuesEdge, dequeuesEdge, installsEdge]);

export default edge;
