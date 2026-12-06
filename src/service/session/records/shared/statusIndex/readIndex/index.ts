import { readFile } from "node:fs/promises";
import { parse } from "@/service/session/records/shared/statusIndex/index.js";
import type { StatusIndex } from "@/service/session/records/shared/statusIndex/index.js";
import parseJson from "@/service/session/records/shared/readObserverRecord/parseJson/index.js";
import resolveStatusIndex from "@/util/runtimePaths/resolveStatusIndex/index.js";

/**
 * Reads a project's status index. Returns null when the file is missing, unreadable, not JSON or
 * not an index of the current version, so the caller treats it as empty and rebuilds it (brief
 * commitment 35). Never throws. Zod-free, because the hook calls it.
 */
export default async function readIndex({ projectKey }: { projectKey: string }): Promise<StatusIndex | null> {
	try {
		const content = await readFile(resolveStatusIndex({ projectKey }), "utf-8");
		const json = parseJson(content);
		return json === undefined ? null : parse(json);
	} catch {
		return null;
	}
}
