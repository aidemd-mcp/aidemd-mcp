import { describe, it, expect } from "vitest";
import splitDocument from "./index.js";

describe("splitDocument", () => {
	it.each([
		["no block", "just a body\n"],
		["an unclosed block", "---\nname: x\n"],
	])("returns no-frontmatter for %s", (_label, content) => {
		expect(splitDocument({ content })).toEqual({ kind: "no-frontmatter" });
	});

	it.each([
		["bad YAML", "---\nname: [unclosed\n---\n"],
		["duplicate keys", "---\nname: a\nname: b\n---\n"],
	])("returns syntax with the parser's message for %s", (_label, content) => {
		const result = splitDocument({ content });
		expect(result.kind).toBe("syntax");
		if (result.kind === "syntax") expect(result.message.length).toBeGreaterThan(0);
	});

	it.each([
		["a list", "---\n- a\n- b\n---\n"],
		["a scalar", "---\njust text\n---\n"],
	])("returns the not-a-mapping syntax message for %s", (_label, content) => {
		expect(splitDocument({ content })).toEqual({
			kind: "syntax",
			message: "The frontmatter is not a mapping of fields.",
		});
	});

	it("treats an empty block as an empty mapping", () => {
		expect(splitDocument({ content: "---\n---\nbody\n" })).toEqual({
			kind: "parsed",
			frontmatter: {},
			body: "body\n",
		});
	});

	it("parses CRLF content", () => {
		const result = splitDocument({ content: "---\r\nname: a\r\ndescription: b\r\n---\r\nbody\r\n" });
		expect(result.kind).toBe("parsed");
		if (result.kind === "parsed") expect(result.frontmatter).toEqual({ name: "a", description: "b" });
	});

	it("keeps the body byte for byte", () => {
		const body = "\n## Strategy\n\n  - one  \n\n\ttabbed\n\n";
		const result = splitDocument({ content: `---\nname: a\n---${body}` });
		expect(result).toEqual({ kind: "parsed", frontmatter: { name: "a" }, body: body.replace(/^\n/, "") });
	});
});
