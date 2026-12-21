import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import scan from "@/util/scan/index.js";
import classifyAideFile from "@/util/governedValue/classifyAideFile/index.js";
import readGovernedValue from "@/util/governedValue/read/index.js";

/**
 * Guard for this repo's own intent specs. This repo dogfoods the alignment
 * field: every intent spec must record `alignment` with a value from the set,
 * under the current name and not the older `status`, so a spec added without
 * it, or with the older name, fails here. The session record and the brain
 * config carry no governed value and must hold no column-0 `alignment:` or
 * `status:` line outside fenced code blocks.
 */

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const GOVERNED_KEY_LINE = /^(alignment|status):/;

/**
 * Finds the column-0 `alignment:` / `status:` lines that sit outside fenced
 * code blocks, as 1-based line numbers. Fences follow CommonMark: 0 to 3
 * leading spaces then three or more backticks or tildes opens a block, and
 * only the same character with a run at least as long, followed by nothing
 * but whitespace, closes it. An unclosed fence runs to the end of the text.
 * Example text inside a fence is not a governed value.
 */
function findGovernedLines(text: string): number[] {
	const found: number[] = [];
	let fence: { char: string; length: number } | null = null;
	text.split(/\r?\n/).forEach((line, index) => {
		const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
		if (fence === null) {
			if (match) fence = { char: match[1][0], length: match[1].length };
			else if (GOVERNED_KEY_LINE.test(line)) found.push(index + 1);
			return;
		}
		const closes =
			match !== null &&
			match[1][0] === fence.char &&
			match[1].length >= fence.length &&
			match[2].trim() === "";
		if (closes) fence = null;
	});
	return found;
}

describe("this repo's intent specs record alignment", () => {
	it("every intent spec holds a set alignment value under the current name", async () => {
		const { files } = await scan(REPO_ROOT);
		const specs = files.filter((f) => classifyAideFile(f.relativePath) === "intent-spec");
		expect(specs.length).toBeGreaterThan(0);

		const failures: string[] = [];
		for (const spec of specs) {
			const content = await readFile(spec.path, "utf8");
			const read = readGovernedValue({ content, kind: "intent-spec" });
			if (read.status !== "ok") {
				failures.push(`${spec.relativePath}: frontmatter is unparsable (${read.detail})`);
			} else if (read.current.state !== "set") {
				failures.push(`${spec.relativePath}: alignment is ${read.current.state}`);
			} else if (read.legacy) {
				failures.push(`${spec.relativePath}: uses the older name status`);
			} else if (read.ambiguous) {
				failures.push(`${spec.relativePath}: holds both alignment and status`);
			}
		}
		expect(failures).toEqual([]);
	}, 30000);

	it.each([".aide/session.aide", ".aide/config/brain.aide"])(
		"%s holds no column-0 alignment or status line",
		async (relativePath) => {
			const content = await readFile(join(REPO_ROOT, relativePath), "utf8");
			expect(findGovernedLines(content)).toEqual([]);
		},
	);
});

describe("findGovernedLines", () => {
	it("finds a column-0 status line outside any fence", () => {
		expect(findGovernedLines("title\nstatus: draft\n")).toEqual([2]);
	});

	it("finds a column-0 alignment line outside any fence", () => {
		expect(findGovernedLines("alignment: aligned\n")).toEqual([1]);
	});

	it("skips governed lines inside a backtick fence", () => {
		expect(findGovernedLines("```yaml\nstatus: draft\nalignment: aligned\n```\n")).toEqual([]);
	});

	it("skips governed lines inside a tilde fence", () => {
		expect(findGovernedLines("~~~\nstatus: draft\n~~~\n")).toEqual([]);
	});

	it("finds a governed line again after the closing fence", () => {
		expect(findGovernedLines("```\nstatus: a\n```\nstatus: b\n")).toEqual([4]);
	});

	it("ignores an indented governed line outside a fence", () => {
		expect(findGovernedLines("  status: x\n")).toEqual([]);
	});

	it("does not close a backtick fence on a tilde line or a shorter backtick run", () => {
		expect(findGovernedLines("````\n~~~\n```\nstatus: x\n````\n")).toEqual([]);
	});

	it("hides everything after an unclosed fence", () => {
		expect(findGovernedLines("```\nstatus: x\nalignment: y\n")).toEqual([]);
	});

	it("gives the same line numbers for CRLF text as for LF text", () => {
		const lf = "status: a\n```\nstatus: b\n```\nalignment: c\n";
		expect(findGovernedLines(lf.replace(/\n/g, "\r\n"))).toEqual(findGovernedLines(lf));
		expect(findGovernedLines(lf)).toEqual([1, 5]);
	});
});
