import { describe, it, expect } from "vitest";
import faultSchema from "./index.js";

function makeFault(overrides: Record<string, unknown> = {}) {
	return {
		file: "component/aidemd-mcp/component.aide",
		rule: "invalid-field",
		message: "must not be empty",
		field: "description",
		...overrides,
	};
}

describe("faultSchema", () => {
	it("accepts the factory fault and parses it to itself", () => {
		const result = faultSchema.safeParse(makeFault());
		expect(result.success).toBe(true);
		expect(result.data).toEqual(makeFault());
	});

	it("accepts a fault with only file, rule and message", () => {
		const fault = { file: ".aide/system.aide", rule: "no-frontmatter", message: "has no frontmatter" };
		const result = faultSchema.safeParse(fault);
		expect(result.success).toBe(true);
		expect(result.data).toEqual(fault);
	});

	it("accepts an unresolved-consume fault with component and surface", () => {
		const fault = makeFault({
			rule: "unresolved-consume",
			field: undefined,
			component: "aidemd-mcp",
			surface: "aidemd-supervisor/bridge/surface/notice",
		});
		expect(faultSchema.safeParse(fault).success).toBe(true);
	});

	it.each(["file", "rule", "message"])("rejects a fault missing %s at that key", (key) => {
		const result = faultSchema.safeParse(makeFault({ [key]: undefined }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual([key]);
	});

	it("rejects a rule outside the list at [rule]", () => {
		const result = faultSchema.safeParse(makeFault({ rule: "unknown" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["rule"]);
	});

	it.each(["", "   "])("rejects the message %j", (message) => {
		const result = faultSchema.safeParse(makeFault({ message }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["message"]);
	});

	it("rejects a surface that is not a surface reference at [surface]", () => {
		const result = faultSchema.safeParse(makeFault({ surface: "aidemd-mcp/notice" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["surface"]);
	});

	it("rejects an unknown key", () => {
		const result = faultSchema.safeParse(makeFault({ extra: true }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
	});
});
