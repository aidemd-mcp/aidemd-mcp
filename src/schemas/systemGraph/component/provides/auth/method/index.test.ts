import { describe, it, expect } from "vitest";
import authMethod from "./index.js";

const METHODS = [
	"none",
	"api-key",
	"basic",
	"bearer",
	"session",
	"oauth2",
	"oidc",
	"iam",
	"mtls",
	"signature",
	"one-time-code",
	"local-user",
	"other",
];

describe("authMethod", () => {
	it("lists exactly the decided methods in order", () => {
		expect(authMethod.options).toEqual(METHODS);
	});

	it.each(METHODS)("accepts %s", (value) => {
		expect(authMethod.safeParse(value).success).toBe(true);
	});

	it.each(["Bearer", "oauth", "apikey", ""])("rejects %j", (value) => {
		expect(authMethod.safeParse(value).success).toBe(false);
	});
});
