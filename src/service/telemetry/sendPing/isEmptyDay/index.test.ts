import { describe, it, expect } from "vitest";
import { examplePing } from "@aidemd-mcp/telemetry-contract";
import isEmptyDay from "./index.js";
import type { UsagePayload } from "@/service/telemetry/types/index.js";

/** The same shape with every number set to zero, so each count is present and none is counted. */
function zeroed<T>(value: T): T {
	if (typeof value === "number") return 0 as T;
	if (typeof value === "object" && value !== null) {
		return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, zeroed(entry)])) as T;
	}
	return value;
}

function makePayload(overrides: Partial<UsagePayload<string | null>> = {}): UsagePayload<string | null> {
	return {
		...zeroed(examplePing),
		node: examplePing.node,
		...overrides,
	};
}

describe("isEmptyDay", () => {
	it("is true with zero sessions and zero tool calls", () => {
		expect(isEmptyDay(makePayload())).toBe(true);
	});

	it("is false with a session", () => {
		expect(isEmptyDay(makePayload({ sessions: 1 }))).toBe(false);
	});

	it("is false with a tool call", () => {
		const toolCalls = { ...zeroed(examplePing.toolCalls), aide_read: 1 };
		expect(isEmptyDay(makePayload({ toolCalls }))).toBe(false);
	});

	it("is false with only an unknown tool call", () => {
		const toolCalls = { ...zeroed(examplePing.toolCalls), unknown: 2 };
		expect(isEmptyDay(makePayload({ toolCalls }))).toBe(false);
	});

	it("stays true when only agents were counted", () => {
		expect(isEmptyDay(makePayload({ agents: { ...zeroed(examplePing.agents), "claude-code": 2, cursor: 1 } }))).toBe(true);
	});

	it("accepts a payload with no install id yet", () => {
		expect(isEmptyDay(makePayload({ installId: null }))).toBe(true);
	});
});
