import { nameSchema } from "@/schemas/systemGraph/legacy/index.js";
import type { Fault } from "@/types/systemGraph/legacy/index.js";

/**
 * Locates a component from its file's place in the chain. `file` is a project-relative POSIX
 * path already judged in place (`component/<a>/component/<b>/component.aide`): the name segments
 * are every second folder segment, `path` is them joined with `/`, and `parent` is `path` without
 * its last segment (null at the top). Each name segment that is not a plain name is one
 * `invalid-folder-name` fault; the path keeps the segment as written.
 */
export default function locateComponent({ file }: { file: string }): {
	path: string;
	parent: string | null;
	faults: Fault[];
} {
	const folders = file.split("/").slice(0, -1);
	const names = folders.filter((_, index) => index % 2 === 1);
	const path = names.join("/");
	const parent = names.length > 1 ? names.slice(0, -1).join("/") : null;

	const faults: Fault[] = names
		.filter((name) => !nameSchema.safeParse(name).success)
		.map((name) => ({
			file,
			rule: "invalid-folder-name",
			component: path,
			message: `Component folder ${name} must be a plain name: lowercase letters and digits, words joined by single hyphens.`,
		}));

	return { path, parent, faults };
}
