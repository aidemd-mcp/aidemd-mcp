import { describe, it, expect } from "vitest";
import faultRuleSchema from "./index.js";

const RULES = [
	"unreadable",
	"no-frontmatter",
	"frontmatter-syntax",
	"invalid-field",
	"component-body",
	"missing-strategy",
	"extra-section",
	"misplaced-file",
	"invalid-folder-name",
	"missing-parent",
	"unresolved-consume",
];

describe("faultRuleSchema", () => {
	it("lists exactly the eleven rules, in order", () => {
		expect(faultRuleSchema.options).toEqual(RULES);
	});

	it.each(RULES)("accepts %s", (rule) => {
		expect(faultRuleSchema.safeParse(rule).success).toBe(true);
	});

	it.each(["Unreadable", "missing_parent", "unknown", ""])("rejects %j", (value) => {
		expect(faultRuleSchema.safeParse(value).success).toBe(false);
	});
});
