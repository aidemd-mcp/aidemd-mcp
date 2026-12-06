import findRunningObserver from "@/observer/findRunningObserver/index.js";
import buildViewLink from "@/observer/buildViewLink/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import callerOf from "@/tools/session/shared/callerOf/index.js";
import type { PagePart } from "@/tools/session/shared/types/index.js";

/** The longest a reply waits for the page to answer (brief commitment 21). */
const PROBE_CAP_MS = 300;

/**
 * Tells whether the observer page runs, for the reply's page part (brief commitment 21). It races the
 * running-observer lookup against a 300 ms timer: a valid answer gives the caller's session link, and a
 * missing record, a throw or the timer gives `running: false`. It never launches anything, never waits
 * longer than the cap and never affects the verdict.
 */
export default async function probePage({ projectRoot }: { projectRoot: string }): Promise<PagePart> {
	let timer: NodeJS.Timeout | undefined;
	const capped = new Promise<null>((done) => {
		timer = setTimeout(() => done(null), PROBE_CAP_MS);
	});

	try {
		const observer = await Promise.race([findRunningObserver(), capped]);
		if (observer === null) return { running: false };

		const caller = await callerOf();
		const { projectKey } = resolve({ projectRoot });
		return { running: true, link: buildViewLink({ observer, view: { projectKey, sessionId: caller.logId } }) };
	} catch {
		// The page is best effort: whatever failed, it reads as not running.
		return { running: false };
	} finally {
		clearTimeout(timer);
	}
}
