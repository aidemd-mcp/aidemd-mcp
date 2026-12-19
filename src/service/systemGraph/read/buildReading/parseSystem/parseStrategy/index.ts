import parseBody from "@/util/parseBody/index.js";
import type { Issue } from "@/types/systemGraph/read/index.js";

/** A line that opens an interaction sequence: a list marker in the first column. */
const OPENING_MARKER = /^[-*] /;

/** What a system file's body holds: its interaction sequences and the issues of its shape. */
export type ParsedStrategy = { strategy: string[]; issues: Issue[] };

/**
 * Parses a system file's body: it is a `## Strategy` section and nothing else. No Strategy section or
 * an empty one is `missing-strategy`; every other section, and text before the first heading, is
 * `extra-section`. A sequence is one bullet: a line starting with `- ` or `* ` in the first column
 * opens one, every other non-blank line joins the sequence above it after a newline, and text with
 * no bullet above it opens one. The opening marker is removed and the rest stays as written. No word
 * or line limits are judged.
 */
export default function parseStrategy({ file, body }: { file: string; body: string }): ParsedStrategy {
	const sections = parseBody(body);
	const issues: Issue[] = [];

	const section = sections.find((candidate) => candidate.heading === "Strategy");
	const strategy = toSequences({ content: section?.content ?? "" });

	if (!section) {
		issues.push({ kind: "broken-rule", rule: "missing-strategy", file, message: "The system file has no ## Strategy section." });
	} else if (strategy.length === 0) {
		issues.push({
			kind: "broken-rule",
			rule: "missing-strategy",
			file,
			message: "The system file's ## Strategy holds no interaction sequences.",
		});
	}

	for (const other of sections) {
		if (other === section) continue;
		const message =
			other.heading === ""
				? "The system file's body is a ## Strategy and nothing else; it holds text before ## Strategy."
				: `The system file's body is a ## Strategy and nothing else; it also holds ## ${other.heading}.`;
		issues.push({ kind: "broken-rule", rule: "extra-section", file, message });
	}

	return { strategy, issues };
}

/** Splits a Strategy's text into sequences: a bullet opens one, any other non-blank line joins the one above. */
function toSequences({ content }: { content: string }): string[] {
	const sequences: string[] = [];
	for (const line of content.split(/\r?\n/)) {
		if (line.trim() === "") continue;
		if (OPENING_MARKER.test(line)) {
			sequences.push(line.replace(OPENING_MARKER, ""));
		} else if (sequences.length === 0) {
			sequences.push(line);
		} else {
			sequences[sequences.length - 1] += `\n${line}`;
		}
	}
	return sequences;
}
