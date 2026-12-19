import { describe, it, expect } from "vitest";
import nameSchema from "./index.js";

const MESSAGE = "must be a plain name: lowercase letters and digits, words joined by single hyphens, such as aidemd-suite";

describe("nameSchema", () => {
	it.each(["aidemd-suite", "brain-md", "api", "v2"])("accepts %s", (value) => {
		expect(nameSchema.safeParse(value).success).toBe(true);
	});

	it.each(["", "Aidemd", "aidemd_suite", "aidemd suite", "-x", "x-", "a--b", "a/b", "@scope/pkg"])(
		"rejects %j with the plain-name message",
		(value) => {
			const result = nameSchema.safeParse(value);
			expect(result.success).toBe(false);
			expect(result.error?.issues[0]?.message).toBe(MESSAGE);
		},
	);
});
