import { describe, it, expect } from "vitest";
import keyPath from "./index.js";

const MESSAGE = "must be a key path: keys joined by /, such as aidemd-supervisor/bridge";

describe("keyPath", () => {
	it.each(["audits", "aidemd-supervisor/bridge", "a/b/c"])("accepts %j", (value) => {
		expect(keyPath.safeParse(value).success).toBe(true);
	});

	it.each(["", "/a", "a/", "a//b", "A/b", "a/B", "a b", "a/b#c", "a_b/c"])("refuses %j with the key path message", (value) => {
		const result = keyPath.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});
});
