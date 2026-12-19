import * as z from "zod";
import item from "../../../shared/item/index.js";
import list from "../../../shared/list/index.js";
import text from "../../../shared/text/index.js";
import link from "../../shared/link/index.js";
import auth from "../auth/index.js";
import channelKind from "../channel/kind/index.js";
import surfaceKind from "../surface/kind/index.js";

/**
 * The base of a provides item, shared by surface and channel: an item with its `type`,
 * `description`, `kind` (at least one value), `auth` and an optional `docs` link. Surface and
 * channel narrow `type` and `kind` when they extend it; it carries no id because it never
 * appears in a published schema.
 */
const providesItemBase = item.extend({
	type: z.enum(["surface", "channel"]),
	description: text,
	kind: list({ item: z.union([surfaceKind, channelKind]), min: 1 }),
	auth,
	docs: link.optional(),
});

export default providesItemBase;
