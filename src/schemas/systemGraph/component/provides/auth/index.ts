import * as z from "zod";
import list from "../../../shared/list/index.js";
import authMethod from "./method/index.js";

/**
 * The `auth` field of a provides item: `["none"]` alone, or a list of one or more of the
 * other methods. A union, so the published schema enforces "none alone" as an `anyOf`.
 */
const auth = z
	.union([list({ item: z.literal("none"), min: 1, max: 1 }), list({ item: authMethod.exclude(["none"]), min: 1 })])
	.meta({ id: "Auth", description: "How a caller proves itself: none alone, or one or more methods from the list." });

export default auth;
