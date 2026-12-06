import { readFile } from "node:fs/promises";
import create from "@/util/runtimePaths/create/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import parseJson from "@/service/session/records/shared/readObserverRecord/parseJson/index.js";
import { parse, type Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { TouchOutcome, TouchPresenceInput } from "@/service/session/records/types/index.js";
import mergePresence from "./mergePresence/index.js";
import writePresence from "./writePresence/index.js";
import pingObserver from "./pingObserver/index.js";
import shouldRefresh from "./shouldRefresh/index.js";

/**
 * Record one hook call for a Claude session (brief commitments #72, #75, #78,
 * #92): merge it into the session's presence file, storing the call's Claude
 * process id, then ping the observer. Presence is refreshed (written, then the
 * observer pinged) when the call changes state, link, transcript path or
 * process id or the stored time is 30 s old; any other call leaves the file
 * and the observer alone, so the stored `at` is the time of the last refresh.
 * The presence file is always written before any ping, so the observer
 * re-reads current state. A caller with more to record before the observer may
 * look (the hook's status line) passes `beforePing`: it is awaited after the
 * presence write and before the ping, whether or not a ping follows, and is
 * not called when the call fails before the write. A session's closing is a
 * status line in its log, not a presence matter, so nothing here writes one.
 * Never throws: every failure is a value in the outcome, because a hook must
 * never fail the host. Writes only under the per-user app-data root, never
 * under the project.
 */
export default async function touchPresence(
	input: TouchPresenceInput,
	{ beforePing }: { beforePing?: () => Promise<void> } = {},
): Promise<TouchOutcome> {
	let linkedSessionId: string | null = null;
	let written = false;

	try {
		// 1. Folders and the presence path; a bad Claude id throws here and writes nothing.
		const { projectKey } = await create({ projectRoot: input.projectRoot });
		const path = resolvePresenceFile({ projectKey, claudeSessionId: input.claudeSessionId });

		// 2. Merge into what is on disk; a missing or malformed file counts as none.
		const existing = await readExisting(path);
		const merged = mergePresence({ existing, next: input });
		linkedSessionId = merged.sessionId ?? null;

		// 3. Refresh only when it matters: otherwise the file and the observer are left alone.
		const refresh = shouldRefresh({ existing, merged });
		if (refresh && JSON.stringify(merged) !== JSON.stringify(existing)) {
			await writePresence({ path, presence: merged });
			written = true;
		}

		// 4. The caller's own records land after presence and before the observer is contacted.
		await beforePing?.();

		// 5. Ping last, after the file and the caller's records are on disk, and only when step 3 refreshed.
		if (!refresh) return { written, linkedSessionId, delivered: false, pinged: false };
		const delivered = await pingObserver({ projectKey, claudeSessionId: input.claudeSessionId });
		return { written, linkedSessionId, delivered, pinged: true };
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		return { written, linkedSessionId, delivered: false, pinged: false, detail };
	}
}

/** The presence record at `path`, or null when it is missing, unreadable or malformed. */
async function readExisting(path: string): Promise<Presence | null> {
	const content = await readFile(path, "utf-8").catch(() => null);
	if (content === null) return null;
	const json = parseJson(content);
	if (json === undefined) return null;
	return parse(json);
}
