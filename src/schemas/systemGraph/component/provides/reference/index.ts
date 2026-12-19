import * as z from "zod";
import KEY_PATTERN from "../../../shared/key/pattern/index.js";
import KEY_PATH_PATTERN from "../../keyPath/pattern/index.js";

/**
 * A reference to a provides item: a key path, `#provides/` and the item's key, such as
 * `audits/rabbitmq#provides/audit-website`. Whether the item found is a surface or a channel is
 * the reader's check.
 */
const providesReference = z
	.string()
	.regex(new RegExp(`^${KEY_PATH_PATTERN}#provides/${KEY_PATTERN}$`), {
		message: "must point at a provides item: a key path, then #provides/ and the item's key, such as audits/rabbitmq#provides/audit-website",
	})
	.meta({ id: "ProvidesReference", description: "A key path, #provides/ and the key of the surface or channel it points at." });

export default providesReference;
