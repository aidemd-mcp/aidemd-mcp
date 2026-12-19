import * as z from "zod";
import KEY_PATTERN from "../../../shared/key/pattern/index.js";

/** One name part of a package: starts with a letter or digit, then letters, digits, `.`, `_` or `-`. */
const PART_PATTERN = "[A-Za-z0-9][A-Za-z0-9._-]*";

/**
 * Where a published package is found: a registry key, `:`, then the package name, such as
 * `npm:@aidemd-mcp/system-specification-graph-contract`. A name is parts joined by `/`, with an
 * optional leading `@scope/`. `@` is allowed only to open a scope, and `:`, `=`, `#` and `^` are
 * not allowed in a name, so a version never passes. The registry is any key, not a closed list.
 * It checks shape only.
 */
const location = z.string().regex(new RegExp(`^${KEY_PATTERN}:(?:@${PART_PATTERN}/)?${PART_PATTERN}(?:/${PART_PATTERN})*$`), {
	message: "must be a registry and a package name with no version, such as npm:@aidemd-mcp/system-specification-graph-contract",
});

export default location;
