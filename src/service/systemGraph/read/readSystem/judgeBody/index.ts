import parseBody from "@/util/parseBody/index.js";
import type { Fault } from "@/types/systemGraph/legacy/index.js";

/** What a system file's body holds: its interaction sequences and the faults of its shape. */
export type JudgedBody = { interactionSequences: string[]; faults: Fault[] };

/**
 * Judges a system file's body: it is a `## Strategy` section and nothing else. No Strategy section or
 * an empty one is `missing-strategy`; every other section, and text before the first heading, is
 * `extra-section`. The interaction sequences are the Strategy's non-blank lines, a leading `- ` or `* `
 * list marker removed and the rest kept as written. No word or line limits are judged.
 */
export default function judgeBody({ file, body }: { file: string; body: string }): JudgedBody {
	const sections = parseBody(body);
	const faults: Fault[] = [];

	const strategy = sections.find((section) => section.heading === "Strategy");
	const interactionSequences = (strategy?.content ?? "")
		.split(/\r?\n/)
		.filter((line) => line.trim() !== "")
		.map((line) => line.replace(/^[-*] /, ""));

	if (!strategy) {
		faults.push({ file, rule: "missing-strategy", message: "The system file has no ## Strategy section." });
	} else if (interactionSequences.length === 0) {
		faults.push({ file, rule: "missing-strategy", message: "The system file's ## Strategy holds no interaction sequences." });
	}

	for (const section of sections) {
		if (section === strategy) continue;
		const message =
			section.heading === ""
				? "The system file's body is a ## Strategy and nothing else; it holds text before ## Strategy."
				: `The system file's body is a ## Strategy and nothing else; it also holds ## ${section.heading}.`;
		faults.push({ file, rule: "extra-section", message });
	}

	return { interactionSequences, faults };
}
