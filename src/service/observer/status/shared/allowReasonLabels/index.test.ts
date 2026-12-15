import { describe, it, expect } from "vitest";
import ALLOW_REASON_LABELS from "./index.js";

describe("ALLOW_REASON_LABELS", () => {
	it.each([
		["system-root", "system root"],
		["system-component", "system component"],
		["contract", "contract"],
		["user-request", "user request"],
	] as const)("words %s as %s", (reason, label) => {
		expect(ALLOW_REASON_LABELS[reason]).toBe(label);
	});

	it("has exactly the four allow reasons as keys", () => {
		expect(Object.keys(ALLOW_REASON_LABELS)).toEqual(["system-root", "system-component", "contract", "user-request"]);
	});
});
