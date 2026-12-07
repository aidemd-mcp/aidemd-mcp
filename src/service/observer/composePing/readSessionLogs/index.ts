import listProjectFolders from "@/util/runtimePaths/listProjectFolders/index.js";
import read from "@/service/session/records/read/index.js";
import readArchive from "@/service/session/records/readArchive/index.js";
import type { SessionLog } from "@/service/session/records/types/index.js";

/**
 * Reads every session log of every project, live and archived, one array per
 * project: the array holds that project's live and archived logs together, so
 * its position in the result can stand for the project. The project key is used
 * only to group and never leaves this helper. Live sessions come from the event
 * module's `read()` (a project with no live log is absent from it); archived
 * ones from `readArchive` for every project folder, so archive-only projects
 * are reached. A session whose records span a live and an archived log appears
 * once per log; deduping is the caller's. Reads only: never writes and never
 * creates the app-data root. Catches nothing: a reader's rejection propagates,
 * because a day composed from only some projects' logs would be partial.
 */
export default async function readSessionLogs(): Promise<SessionLog[][]> {
	// 1. Every project's live sessions and every project folder, together.
	const [projects, folders] = await Promise.all([read(), listProjectFolders()]);

	// 2. Each folder's archive, in parallel.
	const archives = await Promise.all(
		folders.map(async ({ projectKey }) => ({ projectKey, sessions: await readArchive({ projectKey }) })),
	);

	// 3. Group live and archived sessions by project; the key is dropped with the map.
	const byProject = new Map<string, SessionLog[]>();
	for (const { projectKey, sessions } of [...projects, ...archives]) {
		byProject.set(projectKey, [...(byProject.get(projectKey) ?? []), ...sessions]);
	}
	return [...byProject.values()];
}
