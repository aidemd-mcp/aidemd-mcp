import * as z from "zod";
import KEY_PATTERN from "./pattern/index.js";

/**
 * A key: lowercase letters and digits, words joined by single hyphens. It names a folder, a
 * provides item or a relation, and is the unit a key path and a reference are built from.
 */
const key = z.string().regex(new RegExp(`^${KEY_PATTERN}$`), {
	message: "must be a key: lowercase letters and digits, words joined by single hyphens, such as audit-website",
});

export default key;
