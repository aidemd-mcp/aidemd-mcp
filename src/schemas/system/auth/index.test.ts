import { describe, it, expect } from "vitest";
import authSchema from "./index.js";

const METHODS = [
	"none",
	"api-key",
	"basic",
	"bearer",
	"session",
	"oauth2",
	"oidc",
	"mtls",
	"signature",
	"one-time-code",
	"local-user",
	"other",
];

describe("authSchema", () => {
	it("lists exactly the decided methods in order", () => {
		expect(authSchema.options).toEqual(METHODS);
	});

	it.each(METHODS)("accepts %s", (value) => {
		expect(authSchema.safeParse(value).success).toBe(true);
	});

	it.each(["Bearer", "oauth", "apikey", ""])("rejects %j", (value) => {
		expect(authSchema.safeParse(value).success).toBe(false);
	});
});
