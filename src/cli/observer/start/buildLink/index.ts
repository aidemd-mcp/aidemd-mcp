import buildViewLink from "@/observer/buildViewLink/index.js";
import read from "@/service/session/records/read/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";

/**
 * The link `observer start` prints: the newest session of the folder it was run from, so the
 * user lands on the work in progress (brief commitment #40), else the observer's home when that
 * folder cannot be read as a project: no sessions, unreadable logs, or a folder the runtime paths
 * refuse (one holding the user's AIDE folder, such as the home folder). Reads the project's own
 * logs, not the observer, so the link is right even for an observer this command did not start.
 * Never throws, so a link can never fail a start.
 */
export default async function buildLink({
	observer,
	projectRoot,
}: {
	observer: { address: string; token: string };
	projectRoot: string;
}): Promise<string> {
	let projectKey: string;
	try {
		({ projectKey } = resolve({ projectRoot }));
	} catch {
		return buildViewLink({ observer });
	}

	const projects = await read({ projectKey }).catch(() => []);
	const sessions = projects[0]?.sessions ?? [];
	const newest = sessions[sessions.length - 1];
	if (!newest) return buildViewLink({ observer });

	return buildViewLink({ observer, view: { projectKey, sessionId: newest.sessionId } });
}
