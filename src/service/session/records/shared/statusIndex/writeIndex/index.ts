import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import resolveStatusIndex from "@/util/runtimePaths/resolveStatusIndex/index.js";
import type { StatusIndex } from "@/service/session/records/shared/statusIndex/index.js";

/**
 * Replaces a project's status index whole: writes `status-index.json.<pid>.tmp` beside it, then
 * renames it over the file, so a reader sees the old index or the new one, never half of one.
 * Creates the project's records folder when needed. Returns false on any failure, removing the
 * temp file; never throws. Zod-free, because the hook calls it.
 */
export default async function writeIndex({
	projectKey,
	index,
}: {
	projectKey: string;
	index: StatusIndex;
}): Promise<boolean> {
	let temp: string | null = null;
	try {
		const file = resolveStatusIndex({ projectKey });
		temp = `${file}.${process.pid}.tmp`;
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(temp, JSON.stringify(index), "utf-8");
		await rename(temp, file);
		return true;
	} catch {
		if (temp !== null) await rm(temp, { force: true }).catch(() => undefined);
		return false;
	}
}
