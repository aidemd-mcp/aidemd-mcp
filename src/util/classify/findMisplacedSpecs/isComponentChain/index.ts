/**
 * Whether a folder sits in the component chain of a system documentation project: component/<name>,
 * repeated one or more times (component/<name>/component/<name>).
 *
 * `folder` is a POSIX path relative to the project root, "" for the root. True only for an even,
 * non-zero segment count where every even-indexed segment is exactly "component" and every
 * odd-indexed segment is non-empty. Names are not validated against the system name schema here:
 * that belongs to tools/validate.
 */
export default function isComponentChain(folder: string): boolean {
	if (!folder) return false;

	const segments = folder.split("/");
	if (segments.length % 2 !== 0) return false;

	return segments.every((segment, index) => (index % 2 === 0 ? segment === "component" : segment !== ""));
}
