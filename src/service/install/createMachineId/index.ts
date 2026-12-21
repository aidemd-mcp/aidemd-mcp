import ServiceError from "@/error/index.js";
import machineId from "@/service/machineId/index.js";
import type { MachineIdSetup } from "@/types/machineId/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";

/**
 * Makes sure this machine has its id and reports what became of it: the one place
 * the install, `aidemd-mcp init` and `aide_upgrade` turn the machine id service's
 * answer into the report they return, so all three report it the same way.
 *
 * - `created` / `present`: the id, and the file it lives in.
 * - `broken` / `unreadable`: an id file that cannot be used, with the file and the
 *   error's end-user text. It is never replaced.
 * - `not-created`: no id could be written (also the report for an unexpected failure).
 *
 * It never asks and never replaces an id.
 */
export default async function createMachineId(): Promise<MachineIdSetup> {
	const { data, error } = await machineId.create();
	if (error === undefined) {
		return { state: data.created ? "created" : "present", id: data.id, file: data.file };
	}

	const { file } = resolveMachineId();
	const message = error.details.en;
	if (error.code === ServiceError.error.machineId.BROKEN.code) return { state: "broken", file, message };
	if (error.code === ServiceError.error.machineId.UNREADABLE.code) return { state: "unreadable", file, message };
	return { state: "not-created", file, message };
}
