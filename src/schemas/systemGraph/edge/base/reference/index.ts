import * as z from "zod";
import KEY_PATH_PATTERN from "../../../component/keyPath/pattern/index.js";

const STEP_PATTERN = "[^/\\s]+";

/**
 * A reference: a key path, `#`, then a frontmatter path of one or more steps joined by `/`, such as
 * `aidemd-supervisor/bridge#provides/notice`. A step is a field name, a `key` or a string value, with
 * no whitespace and no empty step. A string-value step may itself hold `/` and `#` and is always the
 * last step. Resolving a reference is the reader's job.
 */
const reference = z.string().regex(new RegExp(`^${KEY_PATH_PATTERN}#${STEP_PATTERN}(?:/${STEP_PATTERN})*$`), {
	message: "must be a reference: a key path, #, then a frontmatter path, such as aidemd-supervisor/bridge#provides/notice",
});

export default reference;
