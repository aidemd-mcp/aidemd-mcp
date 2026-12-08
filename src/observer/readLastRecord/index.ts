import { readFile } from "node:fs/promises";
import parseJson from "@/service/session/records/shared/readObserverRecord/parseJson/index.js";
import { parse, type ObserverRecord } from "@/service/session/records/shared/observerRecord/index.js";

/**
 * Reads `observer.json` and returns the record it holds, whatever its pid: the process it names may
 * be long gone. Only a start's port choice and the scan read a record this way, to reuse its port;
 * "is an observer running" stays `findRunningObserver`'s question. A missing file, bad JSON or a
 * record that misses the schema is null. Never throws and never writes.
 */
export default async function readLastRecord({ observerFile }: { observerFile: string }): Promise<ObserverRecord | null> {
	const content = await readFile(observerFile, "utf-8").catch(() => null);
	if (content === null) return null;

	const json = parseJson(content);
	if (json === undefined) return null;

	return parse(json);
}
