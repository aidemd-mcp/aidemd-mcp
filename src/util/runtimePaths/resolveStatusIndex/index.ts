import pickPathModule from "../shared/pickPathModule/index.js";
import resolveAppDataRoot from "../shared/resolveAppDataRoot/index.js";
import isProjectKey from "../isProjectKey/index.js";
import { STATUS_INDEX_FILE } from "../shared/runtimeNames/index.js";

/**
 * Resolve a project's status index file from a project key: one file per
 * project, beside its session logs and outside the project itself. Pure: never
 * writes and creates no folder, since the index is written by records. Throws on
 * a key that is not a safe project key, so an outside value can never point
 * outside the app-data root.
 */
export default function resolveStatusIndex({ projectKey }: { projectKey: string }): string {
	if (!isProjectKey(projectKey)) {
		throw new Error(`Invalid project key "${projectKey}"`);
	}

	return pickPathModule().join(resolveAppDataRoot(), projectKey, STATUS_INDEX_FILE);
}
