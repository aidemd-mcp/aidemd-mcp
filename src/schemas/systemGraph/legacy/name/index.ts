import * as z from "zod";
import KEY_PATTERN from "../../shared/key/pattern/index.js";

/**
 * A plain name: lowercase letters and digits, words joined by single hyphens.
 * It is the rule for the system's `name`, an app root intent's `componentOf`,
 * each component folder name and each surface `name`.
 */
const nameSchema = z
	.string()
	.regex(new RegExp("^" + KEY_PATTERN + "$"), {
		message: "must be a plain name: lowercase letters and digits, words joined by single hyphens, such as aidemd-suite",
	});

export default nameSchema;
