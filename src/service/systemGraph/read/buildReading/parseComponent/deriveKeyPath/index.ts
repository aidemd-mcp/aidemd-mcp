import type { KeyPath } from "@/types/systemGraph/index.js";

/**
 * The key path of the component a file belongs to, from the file's place in the chain. `file` is a
 * project-relative path with `/` (`component/<a>/component/<b>/component.aide`): the keys are every
 * second folder, joined with `/` and kept as written. Nothing is checked here; a folder name that is
 * not a key is `checkFolders`' to report.
 */
export default function deriveKeyPath({ file }: { file: string }): KeyPath {
	return file
		.split("/")
		.slice(0, -1)
		.filter((_, index) => index % 2 === 1)
		.join("/");
}
