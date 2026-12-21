import { randomUUID } from "node:crypto";
import ServiceError, { type ErrorCode, type ServiceResult } from "@/error/index.js";
import isSystemError from "@/service/machineId/shared/isSystemError/index.js";
import readIdFile from "@/service/machineId/shared/readIdFile/index.js";
import createRoot from "@/util/runtimePaths/createRoot/index.js";
import resolveMachineId from "@/util/runtimePaths/resolveMachineId/index.js";
import writeOnce from "./writeOnce/index.js";

/**
 * Gives this machine its id when it has none: writes one random UUID, alone and
 * as plain text, into the machine id file, making the per-user folder when it is
 * missing. An id already there always wins and is never rewritten, repaired or
 * replaced; two processes creating at once both report the id the first one
 * wrote. The id is independent of telemetry: this never reads or writes
 * `telemetry.json`.
 *
 * Returns these error codes:
 * - `BROKEN`: the file holds anything other than exactly one id; it is never replaced.
 * - `UNREADABLE`: the file exists but could not be read; it is never treated as no id yet.
 * - `NOT_CREATED`: the folder or the file could not be written, or the file vanished after another process wrote it.
 * - `UNEXPECTED`: anything else; it never throws.
 */
export default async function create(): Promise<ServiceResult<{ id: string; created: boolean; file: string }, ErrorCode<"machineId">>> {
	// Locate the file; every error carries it.
	const { file } = resolveMachineId();
	const context = { file };
	try {
		// Read what is there: an existing id always wins, and a file that cannot be trusted is never replaced.
		const found = await readIdFile({ file });
		if (found.kind === "valid") return { data: { id: found.id, created: false, file } };
		if (found.kind === "broken") return { error: new ServiceError(ServiceError.error.machineId.BROKEN, { context }) };
	} catch (error) {
		if (isSystemError(error)) return { error: new ServiceError(ServiceError.error.machineId.UNREADABLE, { context, cause: error }) };
		return { error: ServiceError.from(error) };
	}

	// Missing: make the folder, draw an id and write it once.
	const id = randomUUID();
	let written: boolean;
	try {
		await createRoot();
		({ written } = await writeOnce({ file, id }));
	} catch (error) {
		if (isSystemError(error)) return { error: new ServiceError(ServiceError.error.machineId.NOT_CREATED, { context, cause: error }) };
		return { error: ServiceError.from(error) };
	}
	if (written) return { data: { id, created: true, file } };

	// Another process wrote first: report its id, never ours.
	try {
		const winner = await readIdFile({ file });
		if (winner.kind === "valid") return { data: { id: winner.id, created: false, file } };
		if (winner.kind === "broken") return { error: new ServiceError(ServiceError.error.machineId.BROKEN, { context }) };
		return { error: new ServiceError(ServiceError.error.machineId.NOT_CREATED, { context }) };
	} catch (error) {
		if (isSystemError(error)) return { error: new ServiceError(ServiceError.error.machineId.UNREADABLE, { context, cause: error }) };
		return { error: ServiceError.from(error) };
	}
}
