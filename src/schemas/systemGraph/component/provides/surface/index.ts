import * as z from "zod";
import list from "../../../shared/list/index.js";
import providesItemBase from "../base/index.js";
import surfaceKind from "./kind/index.js";

/**
 * A surface a component provides: something another component calls, reads or writes directly.
 * Its `kind` is a list of surface kinds, at least one.
 */
const surface = providesItemBase
	.extend({
		type: z.literal("surface"),
		kind: list({ item: surfaceKind, min: 1 }),
	})
	.meta({ id: "Surface", description: "A surface a component provides: what other components call, read or write directly." });

export default surface;
