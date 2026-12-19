import ServiceError, { type ErrorCode, type ServiceResult } from "@/error/index.js";
import type { Reading } from "@/types/systemGraph/read/index.js";
import { readProjectType } from "@/util/classify/index.js";
import buildReading from "./buildReading/index.js";
import findFiles from "./findFiles/index.js";
import readText from "./readText/index.js";

const SYSTEM_FILE = ".aide/system.aide";

/**
 * Reads a system specification project into its graph: the system from `.aide/system.aide`, every
 * `component.aide` of the chain at any depth as a node under its key path, their ports and the edges
 * between them, and every broken rule and suspect item found as one flat list of issues. `root` is an
 * absolute folder, used as given.
 *
 * Every problem in a file is data in `issues`, named by file and rule, and the graph is still returned:
 * one bad or unreadable file, or a folder that cannot be listed, never fails the read, and no edge is dropped. Nodes come sorted by key
 * path and issues by file, in code-unit order, so two reads of one project are identical. It only
 * reads: no file is written, repaired, normalized or reordered. Callers settle where `root` may be
 * read from (inside the project, or a folder `readAccess.find` allowed) before calling.
 *
 * Returns these error codes:
 * - `NOT_A_SYSTEM_PROJECT`: the folder's .aide folder holds no system.aide, or `root` does not exist or
 *   is a file.
 * - `UNEXPECTED`: anything else, such as a root that cannot be listed; the thrown value is kept as its cause.
 *
 * It never throws.
 */
export default async function read({
	root,
}: {
	root: string;
}): Promise<ServiceResult<Reading, ErrorCode<"systemGraph">>> {
	try {
		if ((await readProjectType({ root })) === "app") {
			return { error: new ServiceError(ServiceError.error.systemGraph.NOT_A_SYSTEM_PROJECT, { context: { root } }) };
		}

		const { components: files, misplaced, unreadableFolders } = await findFiles({ root });
		const [system, components] = await Promise.all([
			readText({ root, path: SYSTEM_FILE }),
			Promise.all(files.map((path) => readText({ root, path }))),
		]);

		return { data: buildReading({ system, components, misplaced, unreadableFolders }) };
	} catch (err) {
		return { error: ServiceError.from(err) };
	}
}
