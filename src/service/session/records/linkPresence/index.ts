import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import mergePresence from "@/service/session/records/touchPresence/mergePresence/index.js";
import writePresence from "@/service/session/records/touchPresence/writePresence/index.js";
import parseJson from "@/service/session/records/shared/readObserverRecord/parseJson/index.js";
import { parse, type Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";

/**
 * Adds a link to one Claude id's presence file without touching its state or time (`joinClear`
 * only): the id's presence takes `logId` as its current `sessionId` and keeps every earlier link
 * (brief commitment 36). A missing presence is created with `state: "working"`, `hookEvent:
 * "SessionStart"` and `at` = now. A link the presence already carries as current writes nothing.
 * Returns whether the presence now holds the link; never throws. Zod-free, because the hook calls it.
 */
export default async function linkPresence({
	projectKey,
	claudeSessionId,
	logId,
}: {
	projectKey: string;
	claudeSessionId: string;
	logId: string;
}): Promise<boolean> {
	try {
		const path = resolvePresenceFile({ projectKey, claudeSessionId });
		const existing = await readExisting(path);
		if (existing?.sessionId === logId) return true;

		const merged = mergePresence({
			existing,
			next: {
				projectRoot: "",
				claudeSessionId,
				hookEvent: existing?.hookEvent ?? "SessionStart",
				state: existing?.state ?? "working",
				at: existing?.at ?? new Date().toISOString(),
				linkSessionId: logId,
			},
		});
		await mkdir(dirname(path), { recursive: true });
		await writePresence({ path, presence: merged });
		return true;
	} catch {
		return false;
	}
}

/** The presence record at `path`, or null when it is missing, unreadable or malformed. */
async function readExisting(path: string): Promise<Presence | null> {
	const content = await readFile(path, "utf-8").catch(() => null);
	if (content === null) return null;
	const json = parseJson(content);
	return json === undefined ? null : parse(json);
}
