import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import readClaudeSessionId from "./index.js";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Every non-test source file under `dir`, as a path relative to `src`. */
function listSources(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return listSources(path);
		return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [relative(srcRoot, path).split(sep).join("/")] : [];
	});
}

describe("readClaudeSessionId", () => {
	it("returns the id when it is one safe session id", () => {
		expect(readClaudeSessionId({ env: { CLAUDE_CODE_SESSION_ID: "3f2a-91bc.7" } })).toBe("3f2a-91bc.7");
	});

	it("returns null when the variable is absent", () => {
		expect(readClaudeSessionId({ env: {} })).toBeNull();
	});

	it.each(["", "../escape", "a/b", ".hidden", "a b", "x".repeat(129)])("returns null for the unsafe value %j", (value) => {
		expect(readClaudeSessionId({ env: { CLAUDE_CODE_SESSION_ID: value } })).toBeNull();
	});
});

describe("environment reads in the package", () => {
	const sources = listSources(srcRoot).map((file) => ({ file, text: readFileSync(join(srcRoot, file), "utf8") }));

	it("only startServer/readClaudeSessionId reads CLAUDE_CODE_SESSION_ID", () => {
		const readers = sources
			.filter(({ text }) => /(\.|\[["'])CLAUDE_CODE_SESSION_ID\b/.test(text))
			.map(({ file }) => file);

		expect(readers).toEqual(["startServer/readClaudeSessionId/index.ts"]);
	});

	it("nothing outside src/cli/hook reads CLAUDE_PID", () => {
		const readers = sources
			.filter(({ text }) => /(\.|\[["'])CLAUDE_PID\b/.test(text))
			.map(({ file }) => file)
			.filter((file) => !file.startsWith("cli/hook/"));

		expect(readers).toEqual([]);
	});
});
