import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { componentSchema } from "@/schemas/systemGraph/legacy/index.js";
import type { Component, Fault, GraphComponent } from "@/types/systemGraph/legacy/index.js";
import checkFrontmatter from "../shared/checkFrontmatter/index.js";
import isFileError from "../shared/isFileError/index.js";
import splitDocument from "../shared/splitDocument/index.js";
import locateComponent from "./locateComponent/index.js";

/**
 * Reads one component file of the chain into a graph component. The path and parent come from
 * the file's folders; the frontmatter is checked with `componentSchema`; a body that is not
 * blank is a `component-body` fault. The component is always returned, with `page: null` when
 * the file cannot be read or its frontmatter breaks the format, so the graph keeps every file
 * under its path. A filesystem failure on the file is an `unreadable` fault and the read carries
 * on; any other failure is rethrown untouched. Every fault carries the component's path.
 */
export default async function readComponent({
	root,
	file,
}: {
	root: string;
	file: string;
}): Promise<{ component: GraphComponent; faults: Fault[] }> {
	const { path, parent, faults: locationFaults } = locateComponent({ file });
	const faults: Fault[] = [...locationFaults];
	const withPage = (page: Component | null) => ({ component: { path, parent, file, page }, faults });

	let content: string;
	try {
		content = await readFile(join(root, file), "utf8");
	} catch (err) {
		if (!isFileError(err)) throw err;
		faults.push({
			file,
			rule: "unreadable",
			component: path,
			message: `The file could not be read (${err.code}).`,
		});
		return withPage(null);
	}

	const document = splitDocument({ content });
	if (document.kind === "no-frontmatter") {
		faults.push({
			file,
			rule: "no-frontmatter",
			component: path,
			message: "The file has no frontmatter block between --- lines.",
		});
		return withPage(null);
	}
	if (document.kind === "syntax") {
		faults.push({
			file,
			rule: "frontmatter-syntax",
			component: path,
			message: `The frontmatter is not valid YAML: ${document.message}`,
		});
		return withPage(null);
	}

	const checked = checkFrontmatter({ schema: componentSchema, frontmatter: document.frontmatter, file });
	if (checked.kind === "invalid") faults.push(...checked.faults.map((fault) => ({ ...fault, component: path })));

	if (document.body.trim() !== "") {
		faults.push({
			file,
			rule: "component-body",
			component: path,
			message: "A component file is frontmatter only; this one has a body.",
		});
	}

	return withPage(checked.kind === "valid" ? checked.value : null);
}
