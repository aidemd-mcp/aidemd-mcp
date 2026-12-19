import { describe, it, expect } from "vitest";
import reference from "./index.js";

const MESSAGE = "must be a reference: a key path, #, then a frontmatter path, such as aidemd-supervisor/bridge#provides/notice";

describe("reference", () => {
	it.each([
		"aidemd-supervisor/bridge#provides/notice",
		"audits/rabbitmq#provides/audit-website-dead/deadLettersFrom",
		"audits/rabbitmq#provides/audit-website-dead/deadLettersFrom/audits/rabbitmq#provides/audit-website",
		"a#name",
		"a#provides/Not-A-Key",
	])("accepts %j", (value) => {
		expect(reference.safeParse(value).success).toBe(true);
	});

	it.each(["", "a", "a#", "#provides/x", "a#provides/", "a#/x", "a#x//y", "a#x y", "a#x/ y", "A#x", "a/#x"])(
		"refuses %j with the reference message",
		(value) => {
			const result = reference.safeParse(value);
			expect(result.success).toBe(false);
			expect(result.error?.issues[0]?.message).toBe(MESSAGE);
		},
	);
});
