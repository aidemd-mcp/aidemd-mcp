import { describe, it, expect } from "vitest";
import describeRef from "./index.js";

describe("describeRef", () => {
	it("names a log id by its first 8 characters", () => {
		expect(describeRef({ ref: { sessionId: "0123456789abcdef" } })).toBe("session 01234567");
	});

	it("names a conversation id by its first 8 characters", () => {
		expect(describeRef({ ref: { claudeSessionId: "fedcba9876543210" } })).toBe("conversation fedcba98");
	});

	it("keeps an id shorter than 8 characters whole", () => {
		expect(describeRef({ ref: { sessionId: "abc" } })).toBe("session abc");
	});
});
