import * as z from "zod";
import list from "../../../shared/list/index.js";
import link from "../../shared/link/index.js";
import providesItemBase from "../base/index.js";
import providesReference from "../reference/index.js";
import channelKind from "./kind/index.js";

/**
 * A channel a queue provides: a job or event type that components put messages on and take off.
 * Its `kind` is a list of channel kinds, at least one; `schema` links the published payload schema
 * and is required; `deadLettersFrom` lists the channels whose failures this one receives.
 */
const channel = providesItemBase
	.extend({
		type: z.literal("channel"),
		kind: list({ item: channelKind, min: 1 }),
		schema: link,
		deadLettersFrom: list({ item: providesReference }).optional(),
	})
	.meta({ id: "Channel", description: "A channel a queue provides: a message type components put on and take off, with its payload schema." });

export default channel;
