import { parse } from "yaml";
import locate from "@/util/frontmatterBlock/locate/index.js";
import parseFrontmatter from "@/util/parseFrontmatter/index.js";

/** What a file's content is: no frontmatter block, a block that is not a YAML mapping, or a mapping and the body after it. */
export type SplitDocument =
	| { kind: "no-frontmatter" }
	| { kind: "syntax"; message: string }
	| { kind: "parsed"; frontmatter: Record<string, unknown>; body: string };

/**
 * Splits a document's content into its raw frontmatter mapping and its body. The block is found by
 * `frontmatterBlock/locate` and the body by `parseFrontmatter`, so the block's end has one rule.
 * A parser throw (bad YAML, duplicate keys) and a frontmatter that is a list or a scalar are `syntax`;
 * an empty block is an empty mapping. Never trims or rewrites the content.
 */
export default function splitDocument({ content }: { content: string }): SplitDocument {
	const block = locate(content);
	if (!block) return { kind: "no-frontmatter" };

	let value: unknown;
	try {
		value = parse(block.yaml);
	} catch (err) {
		return { kind: "syntax", message: err instanceof Error ? err.message : String(err) };
	}

	const frontmatter = value ?? {};
	if (typeof frontmatter !== "object" || Array.isArray(frontmatter)) {
		return { kind: "syntax", message: "The frontmatter is not a mapping of fields." };
	}

	return { kind: "parsed", frontmatter: frontmatter as Record<string, unknown>, body: parseFrontmatter(content).body };
}
