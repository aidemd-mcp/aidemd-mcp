import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

/** Every non-test `.ts` file of the module, with its source. */
async function sources(): Promise<Array<{ file: string; text: string }>> {
	const entries = await readdir(here, { recursive: true, withFileTypes: true });
	const files = entries
		.filter((entry) => entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts"))
		.map((entry) => join(entry.parentPath, entry.name));
	return Promise.all(files.map(async (file) => ({ file, text: await readFile(file, "utf8") })));
}

describe("system read source", () => {
	it("finds the module's source files", async () => {
		expect((await sources()).length).toBeGreaterThan(10);
	});

	it("imports zod as a type only, so the format's rules come only from src/schemas/systemGraph", async () => {
		for (const { file, text } of await sources()) {
			const imports = text.match(/^\s*import\b[^;]*?from\s+["']zod["']/gm) ?? [];
			const valueImports = imports.filter((statement) => !/^\s*import\s+type\b/.test(statement));
			expect(valueImports, file).toEqual([]);
		}
	});

	it("never writes: no writeFile, appendFile, rename, rm, unlink or mkdir call", async () => {
		for (const { file, text } of await sources()) {
			expect(text.match(/\b(writeFile|appendFile|rename|rm|unlink|mkdir)\s*\(/g) ?? [], file).toEqual([]);
		}
	});
});
