import { isAbsolute, relative, sep } from "node:path";

/**
 * Says whether `path` is `folder` itself or lies below it, by whole path
 * segments, so `/a/brain-md` is not inside `/a/brain`. Lexical only: it never
 * touches the filesystem, so both arguments must already be real paths
 * (links resolved) for the answer to mean anything. A path on another drive is
 * outside.
 */
export default function isInside({ folder, path }: { folder: string; path: string }): boolean {
	const between = relative(folder, path);
	if (between === "") return true;
	if (isAbsolute(between)) return false;
	return between !== ".." && !between.startsWith(`..${sep}`);
}
