/** The unanchored regex source of a plain name: lowercase letters and digits, words joined by single hyphens. */
const NAME_PATTERN = "[a-z0-9]+(?:-[a-z0-9]+)*";

export default NAME_PATTERN;
