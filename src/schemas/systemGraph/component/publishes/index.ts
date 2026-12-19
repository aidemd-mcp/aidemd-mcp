import item from "../../shared/item/index.js";
import text from "../../shared/text/index.js";
import link from "../shared/link/index.js";
import location from "./location/index.js";

/**
 * A package a component publishes for other components' code to include: an item with its
 * `description`, its `location` (a registry and a package name, never a version) and an optional
 * `docs` link. It has no `type`, because it is not a provides item.
 */
const publishesItem = item
	.extend({
		description: text,
		location,
		docs: link.optional(),
	})
	.meta({ id: "PublishesItem", description: "A package a component publishes for other components' code to include." });

export default publishesItem;
