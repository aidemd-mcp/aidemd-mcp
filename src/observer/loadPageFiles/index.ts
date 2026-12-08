import { readFile } from "node:fs/promises";
import { join } from "node:path";
import describeError from "@/util/describeError/index.js";
import locatePageAssets from "../locatePageAssets/index.js";
import pageAssets from "../shared/pageAssets/index.js";
import type { PageFile, PageFiles } from "../types/index.js";

/**
 * Reads the page's script and stylesheet, once, for the observer to serve. The observer serves the
 * page of the version it runs, so this is called at start and the result held on the context;
 * nothing re-reads a file per request. Reads exactly the names in `pageAssets.contentTypes`, in
 * parallel: bytes are `loaded`, an absent file is `missing` (the bundle was not built), any other
 * failure is `unreadable` with the error text. Never throws.
 */
export default async function loadPageFiles(): Promise<PageFiles> {
	const folder = locatePageAssets();
	const names = Object.keys(pageAssets.contentTypes);
	const files = await Promise.all(
		names.map(async (name): Promise<PageFile> => {
			try {
				return { kind: "loaded", body: await readFile(join(folder, name)) };
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code === "ENOENT") return { kind: "missing" };
				return { kind: "unreadable", reason: describeError({ error }) };
			}
		}),
	);
	return Object.fromEntries(names.map((name, index) => [name, files[index]!]));
}
