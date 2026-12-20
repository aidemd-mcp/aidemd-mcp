import list from "../../shared/list/index.js";
import providesReference from "../provides/reference/index.js";
import surface from "../provides/surface/index.js";
import publishesItem from "../publishes/index.js";
import publishesReference from "../publishes/reference/index.js";
import componentBase from "../base/index.js";

/**
 * The frontmatter shared by the component roles that consume: the base with surface-item
 * `provides` (required, may be empty), `consumes` (required, may be empty) and the optional
 * `enqueues`, `dequeues`, `publishes` (packages it publishes) and `installs` (published packages
 * it includes). Project and subcomponent extend it with their `role`; it carries no id because it
 * never appears in a published schema.
 */
const consumer = componentBase.extend({
	provides: list({ item: surface }),
	consumes: list({ item: providesReference }),
	enqueues: list({ item: providesReference }).optional(),
	dequeues: list({ item: providesReference }).optional(),
	publishes: list({ item: publishesItem }).optional(),
	installs: list({ item: publishesReference }).optional(),
});

export default consumer;
