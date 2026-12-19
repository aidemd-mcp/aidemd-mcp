import ServiceError, { type ErrorCode, type ServiceResult } from "@/error/index.js";
import type { ComponentGraph } from "@/types/systemGraph/legacy/index.js";
import { readProjectType } from "@/util/classify/index.js";
import findFiles from "./findFiles/index.js";
import findMissingParents from "./findMissingParents/index.js";
import readComponent from "./readComponent/index.js";
import readSystem from "./readSystem/index.js";
import resolveConsumes from "./resolveConsumes/index.js";

/** Orders two strings by code unit, so the same project always reads the same on every machine. */
function byCodeUnit(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Reads a system documentation project into its component graph: the system intent from
 * `.aide/system.aide`, every `component.aide` of the chain at any depth under its full component
 * path with its parent, and each component's consumes resolved against the surfaces the other
 * components provide. `root` is an absolute folder, used as given.
 *
 * Every fault found in a file is data in `faults`, named by file and rule, and the graph is still
 * returned: one bad file never fails the read, and no `consumes` edge is dropped. Components come
 * sorted by path and faults by file, in code-unit order, so two reads of one project are identical.
 * It only reads: no file is written, repaired, normalized or reordered. Callers settle where `root`
 * may be read from (inside the project, or a folder `readAccess.find` allowed) before calling.
 *
 * Returns these error codes:
 * - `NOT_A_SYSTEM_PROJECT`: the folder's .aide folder holds no system.aide.
 * - `UNEXPECTED`: anything else, such as a root that cannot be read; the thrown value is kept as its cause.
 *
 * It never throws.
 */
export default async function read({
	root,
}: {
	root: string;
}): Promise<ServiceResult<ComponentGraph, ErrorCode<"systemGraph">>> {
	try {
		if ((await readProjectType({ root })) === "app") {
			return { error: new ServiceError(ServiceError.error.systemGraph.NOT_A_SYSTEM_PROJECT, { context: { root } }) };
		}

		const { components: files, faults: placementFaults } = await findFiles({ root });
		const [{ system, faults: systemFaults }, readComponents] = await Promise.all([
			readSystem({ root }),
			Promise.all(files.map((file) => readComponent({ root, file }))),
		]);

		const components = readComponents.map(({ component }) => component).sort((a, b) => byCodeUnit(a.path, b.path));
		const { consumes, faults: consumeFaults } = resolveConsumes({ components });

		const faults = [
			...placementFaults,
			...systemFaults,
			...readComponents.flatMap(({ faults }) => faults),
			...consumeFaults,
			...findMissingParents({ components }),
		].sort((a, b) => byCodeUnit(a.file, b.file));

		return { data: { system, components, consumes, faults } };
	} catch (err) {
		return { error: ServiceError.from(err) };
	}
}
