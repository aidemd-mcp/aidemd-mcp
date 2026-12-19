import * as z from "zod";
import KEY_PATH_PATTERN from "./pattern/index.js";

/**
 * A key path: keys joined by `/`, such as `aidemd-supervisor/bridge`. It names a component by its
 * place in the folder tree; no `component/` folder segment appears in it, and whether the path
 * resolves to a folder is the reader's check.
 */
const keyPath = z.string().regex(new RegExp(`^${KEY_PATH_PATTERN}$`), {
	message: "must be a key path: keys joined by /, such as aidemd-supervisor/bridge",
});

export default keyPath;
