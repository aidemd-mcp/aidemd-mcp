import * as z from "zod";
import KEY_PATTERN from "../../shared/key/pattern/index.js";

/**
 * A consumed surface: the path of the component that provides it, then `/surface/`, then the surface name,
 * such as aidemd-supervisor/api/surface/supervisor-api. The component path is written without the
 * `component/` folders the files nest in. This checks the shape only; resolving it is the reader's job.
 */
const surfaceReferenceSchema = z
	.string()
	.regex(new RegExp("^" + KEY_PATTERN + "(?:/" + KEY_PATTERN + ")*/surface/" + KEY_PATTERN + "$"), {
		message: "must be a component path and a surface name, such as aidemd-supervisor/api/surface/supervisor-api",
	});

export default surfaceReferenceSchema;
