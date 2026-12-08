import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import aidePackage from "../aidePackage/index.js";

/**
 * Names the bin entry point of the aide package installed in `packageDir`: the
 * manifest's `bin` when it is a string, or `bin[aidePackage.command]` when it is
 * a record, joined to the folder. Resolves the absolute path with every `\` turned
 * into `/`, ready to sit inside `node "<entry>" hook`, or `null` when the
 * manifest is unreadable or not JSON, names no usable bin, or the bin file does
 * not exist. A parser's "no" is its own business, so it catches here. It does not
 * judge a `"` in the path: its callers do. Never throws.
 */
export default async function resolveBinEntry({ packageDir }: { packageDir: string }): Promise<string | null> {
	try {
		const manifest = JSON.parse(await readFile(join(packageDir, "package.json"), "utf-8")) as {
			bin?: string | Record<string, string>;
		};
		const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[aidePackage.command];
		if (typeof bin !== "string" || bin === "") return null;

		const entry = join(packageDir, bin);
		await access(entry);
		return entry.replace(/\\/g, "/");
	} catch {
		return null;
	}
}
