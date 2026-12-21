import ServiceError, { type ErrorCode, type ServiceResult } from "@/error/index.js";
import isSystemError from "@/service/machineId/shared/isSystemError/index.js";
import readIdFile from "@/service/machineId/shared/readIdFile/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";

/**
 * Reads this machine's id without changing anything: it never creates the file
 * or its folder. No file yet is data (`id: null`), not a failure; the file's
 * path is in every answer so a caller can show it.
 *
 * Returns these error codes:
 * - `BROKEN`: the file holds anything other than exactly one id; it is never repaired.
 * - `UNREADABLE`: the file could not be read (a permission, a folder at its path).
 * - `UNEXPECTED`: anything else; it never throws.
 */
export default async function read(): Promise<ServiceResult<{ id: string | null; file: string }, ErrorCode<"machineId">>> {
	const { file } = resolveMachineId();
	try {
		const found = await readIdFile({ file });
		if (found.kind === "missing") return { data: { id: null, file } };
		if (found.kind === "broken") {
			return { error: new ServiceError(ServiceError.error.machineId.BROKEN, { context: { file } }) };
		}
		return { data: { id: found.id, file } };
	} catch (error) {
		if (isSystemError(error)) {
			return { error: new ServiceError(ServiceError.error.machineId.UNREADABLE, { context: { file }, cause: error }) };
		}
		return { error: ServiceError.from(error) };
	}
}
