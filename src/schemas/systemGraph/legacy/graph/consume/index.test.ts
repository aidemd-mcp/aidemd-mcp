import { describe, it, expect } from "vitest";
import componentConsumeSchema from "./index.js";

function makeConsume(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		consumer: "aidemd-mcp",
		reference: "aidemd-supervisor/bridge/surface/notice",
		provider: "aidemd-supervisor/bridge",
		surface: "notice",
		resolution: "resolved",
		...overrides,
	};
}

describe("componentConsumeSchema", () => {
	it("accepts the factory consume and parses it to itself", () => {
		const result = componentConsumeSchema.safeParse(makeConsume());
		expect(result.success).toBe(true);
		expect(result.data).toEqual(makeConsume());
	});

	it.each(["resolved", "unresolved", "provider-invalid"])("accepts resolution %s", (resolution) => {
		expect(componentConsumeSchema.safeParse(makeConsume({ resolution })).success).toBe(true);
	});

	it("rejects resolution dangling at resolution", () => {
		const result = componentConsumeSchema.safeParse(makeConsume({ resolution: "dangling" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["resolution"]);
	});

	it("rejects a reference without /surface/ at reference", () => {
		const result = componentConsumeSchema.safeParse(makeConsume({ reference: "aidemd-supervisor/bridge/notice" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["reference"]);
	});

	it("rejects surface Notice at surface", () => {
		const result = componentConsumeSchema.safeParse(makeConsume({ surface: "Notice" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["surface"]);
	});

	it("rejects an unknown key", () => {
		const result = componentConsumeSchema.safeParse(makeConsume({ extra: true }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
	});
});
