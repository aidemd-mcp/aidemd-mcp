import { parse } from "yaml";

/**
 * Reads a quoted YAML scalar out of a cut frontmatter head the way the full YAML parse
 * reads it, so the shallow scan's regex fallback gives a quoted description the same text
 * the deep scan does (quotes removed, escapes decoded, line breaks folded). `text` starts
 * at the opening quote (`"` or `'`) and runs to the end of the head; anything after the
 * closing quote (a trailing comment, the next key) is never read. A scalar the head cut
 * off before its closing quote is read as far as it goes. The value is parsed by the same
 * `yaml` package `parseFrontmatter` uses; when that cannot parse it (a cut inside an
 * escape, or an escape YAML refuses) the raw text between the quotes is returned with its
 * line breaks folded to one space. Never throws.
 */
export default function unquoteScalar(text: string): string {
	const quote = text[0];
	let close = -1;
	let cutInEscape = false;
	for (let i = 1; i < text.length; i++) {
		const char = text[i];
		if (quote === '"' && char === "\\") {
			i++;
			cutInEscape = i >= text.length;
			continue;
		}
		if (char !== quote) continue;
		if (quote === "'" && text[i + 1] === "'") {
			i++;
			continue;
		}
		close = i;
		break;
	}

	const closed = close !== -1;
	const source = closed ? text.slice(0, close + 1) : text + quote;
	// a head cut right after a backslash would have the appended quote read as the escaped character
	if (!cutInEscape) {
		try {
			const value: unknown = parse(source);
			if (typeof value === "string") return value;
		} catch {
			// the parser refused the text; the raw inner text below is the answer
		}
	}

	return text
		.slice(1, closed ? close : undefined)
		.replace(/\s*\n\s*/g, " ")
		.trim();
}
