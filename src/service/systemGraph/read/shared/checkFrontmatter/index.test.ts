import { describe, it, expect } from "vitest";
import { componentSchema, documentSchema } from "@/schemas/systemGraph/legacy/index.js";
import checkFrontmatter from "./index.js";

const file = "component/a/component.aide";

const page = {
	source: "git@github.com:owner/repo.git",
	description: "The thing.",
	consumes: [],
	provides: [{ name: "api", kind: "http", description: "An API.", auth: ["none"] }],
};

function invalidFaults(result: ReturnType<typeof checkFrontmatter>) {
	if (result.kind !== "invalid") throw new Error("expected invalid");
	return result.faults;
}

describe("checkFrontmatter", () => {
	it("returns a value equal to the input on success", () => {
		const result = checkFrontmatter({ schema: componentSchema, frontmatter: page, file });
		expect(result).toEqual({ kind: "valid", value: page });
	});

	it("returns a document value on success", () => {
		const document = {
			scope: "system",
			approval: "approved",
			name: "aidemd-suite",
			description: "The suite.",
			intent: "Document it.",
		};
		expect(checkFrontmatter({ schema: documentSchema, frontmatter: document, file })).toEqual({
			kind: "valid",
			value: document,
		});
	});

	it("reports a missing field with its name", () => {
		const { source: _source, ...withoutSource } = page;
		const faults = invalidFaults(checkFrontmatter({ schema: componentSchema, frontmatter: withoutSource, file }));
		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ file, rule: "invalid-field", field: "source" });
	});

	it("reports a bad source with the schema's own message", () => {
		const bad = { ...page, source: "my-package" };
		const result = checkFrontmatter({ schema: componentSchema, frontmatter: bad, file });
		const issue = componentSchema.safeParse(bad).error?.issues[0];
		const faults = invalidFaults(result);
		expect(faults).toHaveLength(1);
		expect(faults[0]).toMatchObject({ rule: "invalid-field", field: "source", message: issue?.message });
	});

	it("reports one fault per unknown key", () => {
		const faults = invalidFaults(
			checkFrontmatter({ schema: componentSchema, frontmatter: { ...page, owns: 1, extra: 2 }, file }),
		);
		expect(faults).toHaveLength(2);
		expect(faults.map((f) => f.field).sort()).toEqual(["extra", "owns"]);
		expect(faults.map((f) => f.message).sort()).toEqual([
			"Unknown field: the format has no extra.",
			"Unknown field: the format has no owns.",
		]);
	});

	it("reports a nested surface issue with a dotted field", () => {
		const bad = { ...page, provides: [{ ...page.provides[0], auth: [] }] };
		const faults = invalidFaults(checkFrontmatter({ schema: componentSchema, frontmatter: bad, file }));
		expect(faults.some((f) => f.field === "provides.0.auth")).toBe(true);
	});

	it("gives a root-level issue no field", () => {
		const faults = invalidFaults(checkFrontmatter({ schema: componentSchema, frontmatter: "text", file }));
		expect(faults).toHaveLength(1);
		expect(faults[0]).not.toHaveProperty("field");
	});
});
