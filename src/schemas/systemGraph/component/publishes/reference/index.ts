import * as z from "zod";
import KEY_PATTERN from "../../../shared/key/pattern/index.js";
import KEY_PATH_PATTERN from "../../keyPath/pattern/index.js";

/**
 * A reference to a publishes item: a key path, `#publishes/` and the item's key, such as
 * `aidemd-mcp#publishes/system-specification-graph-contract`.
 */
const publishesReference = z
	.string()
	.regex(new RegExp(`^${KEY_PATH_PATTERN}#publishes/${KEY_PATTERN}$`), {
		message:
			"must point at a publishes item: a key path, then #publishes/ and the item's key, such as aidemd-mcp#publishes/system-specification-graph-contract",
	})
	.meta({ id: "PublishesReference", description: "A key path, #publishes/ and the key of the published package it points at." });

export default publishesReference;
