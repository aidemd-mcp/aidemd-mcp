import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

/** The files of `dir` and under it with their source, test files kept or left out. */
async function sourcesOf({ dir, tests }: { dir: string; tests: boolean }): Promise<Array<{ file: string; text: string }>> {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	const files = entries
		.filter((entry) => entry.isFile() && entry.name.endsWith(".ts") && (tests || !entry.name.endsWith(".test.ts")))
		.map((entry) => join(entry.parentPath, entry.name));
	return Promise.all(files.map(async (file) => ({ file, text: await readFile(file, "utf8") })));
}

/** Every non-test `.ts` file of the module, with its source. */
async function sources(): Promise<Array<{ file: string; text: string }>> {
	return sourcesOf({ dir: here, tests: false });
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

	it("keeps buildReading pure: no file under it imports a node: module, findFiles, readText, @/error or a @/util helper but the three that parse text", async () => {
		const allowedUtil = /^@\/util\/(frontmatterBlock|parseFrontmatter|parseBody)\//;
		const found = await sourcesOf({ dir: join(here, "buildReading"), tests: true });
		expect(found.length).toBeGreaterThan(30);

		for (const { file, text } of found) {
			const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1]!);
			for (const specifier of specifiers) {
				expect(specifier.startsWith("node:"), `${file}: ${specifier}`).toBe(false);
				expect(/\b(findFiles|readText)\b/.test(specifier), `${file}: ${specifier}`).toBe(false);
				expect(specifier.startsWith("@/error"), `${file}: ${specifier}`).toBe(false);
				if (specifier.startsWith("@/util")) expect(allowedUtil.test(specifier), `${file}: ${specifier}`).toBe(true);
			}
		}
	});
});
