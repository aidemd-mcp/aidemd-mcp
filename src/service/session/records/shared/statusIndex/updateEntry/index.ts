import readIndex from "@/service/session/records/shared/statusIndex/readIndex/index.js";
import writeIndex from "@/service/session/records/shared/statusIndex/writeIndex/index.js";
import { INDEX_VERSION } from "@/service/session/records/shared/statusIndex/index.js";
import type { IndexEntry } from "@/service/session/records/shared/statusIndex/index.js";

/**
 * Sets or deletes one log's entry in the project status index: reads the index (a missing or
 * unreadable one starts empty), changes the one entry (`null` deletes it) and writes it back.
 * Two writers racing can lose an entry; the stamp check of `readStatus` turns that into one extra
 * log read, never a wrong `closed` (brief commitment 35). Returns whether the write landed; never
 * throws. Zod-free, because the hook calls it.
 */
export default async function updateEntry({
	projectKey,
	logId,
	entry,
}: {
	projectKey: string;
	logId: string;
	entry: IndexEntry | null;
}): Promise<boolean> {
	const current = (await readIndex({ projectKey })) ?? { v: INDEX_VERSION, logs: {} };
	const logs = { ...current.logs };
	if (entry === null) {
		delete logs[logId];
	} else {
		logs[logId] = entry;
	}
	return writeIndex({ projectKey, index: { v: INDEX_VERSION, logs } });
}
