import type { KeyPath } from "@/types/systemGraph/index.js";

/**
 * The project-relative path where a component's file belongs: each key of its key path sits in a
 * `component` folder, and the file is `component.aide`. `a/b` gives
 * `component/a/component/b/component.aide`. The key path is not checked.
 */
export default function deriveFile({ keyPath }: { keyPath: KeyPath }): string {
	return `${keyPath
		.split("/")
		.map((key) => `component/${key}`)
		.join("/")}/component.aide`;
}
