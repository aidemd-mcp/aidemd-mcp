import type { MachineIdPaths } from "../types/index.js";
import pickPathModule from "../shared/pickPathModule/index.js";
import resolveAppDataRoot from "../shared/resolveAppDataRoot/index.js";
import { MACHINE_ID_FILE } from "../shared/runtimeNames/index.js";

/**
 * Resolve the per-user machine id file, beside `observer.json` at the app-data
 * root. Takes no project, so no caller can resolve it "per project". Pure:
 * locating the file never touches the filesystem, so it never creates or
 * writes it.
 */
export default function resolveMachineId(): MachineIdPaths {
	return { file: pickPathModule().join(resolveAppDataRoot(), MACHINE_ID_FILE) };
}
