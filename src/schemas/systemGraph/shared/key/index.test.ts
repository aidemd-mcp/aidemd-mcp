import { describe, it, expect } from "vitest";
import key from "./index.js";

const MESSAGE = "must be a key: lowercase letters and digits, words joined by single hyphens, such as audit-website";

describe("key", () => {
	it.each(["a", "audit-website", "s3", "oauth2-token", "a-b-c-1"])("accepts %j", (value) => {
		expect(key.safeParse(value).success).toBe(true);
	});

	it.each(["", "Audit", "a_b", "-a", "a-", "a--b", "a b", "a/b", "é"])("refuses %j with the key message", (value) => {
		const result = key.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});
});
