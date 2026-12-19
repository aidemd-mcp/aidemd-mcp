import KEY_PATTERN from "../../../shared/key/pattern/index.js";

/** The unanchored regex source of a key path: keys joined by `/`. A reference builds on it, so the rule is written once. */
const KEY_PATH_PATTERN = `${KEY_PATTERN}(?:/${KEY_PATTERN})*`;

export default KEY_PATH_PATTERN;
