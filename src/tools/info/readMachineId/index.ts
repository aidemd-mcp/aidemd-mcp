import ServiceError from "@/error/index.js";
import machineId from "@/service/machineId/index.js";
import type { MachineIdReading } from "@/types/machineId/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";

/**
 * Reads this machine's id for the boot report, as a structured state that is
 * never a throw: the id (`present`), no id yet (`none`), or the file is
 * `unreadable` or `broken`, naming the file with the service's own fixed text.
 *
 * Read-only: it never creates the id, even when it is missing (`aide_init` and
 * `aide_upgrade` do that), and it never replaces or repairs a broken file.
 */
export default async function readMachineId(): Promise<MachineIdReading> {
	const { data, error } = await machineId.read();
	if (error) {
		const { file } = resolveMachineId();
		const state = error.code === ServiceError.error.machineId.BROKEN.code ? "broken" : "unreadable";
		return { state, file, message: error.details.en };
	}
	if (data.id === null) return { state: "none", file: data.file };
	return { state: "present", id: data.id, file: data.file };
}
