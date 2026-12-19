import * as z from "zod";
import { describe, it, expect } from "vitest";
import link from "./index.js";

const MESSAGE = "must be an http or https URL";

const ACCEPTED = [
	"http://example.com",
	"https://example.com/docs/api",
	"https://example.com/a?b=c#d",
	"HTTPS://Example.com/x",
	"https://user:pw@h.com:8080/x",
	"https://[::1]/x",
];

const REFUSED = [
	"",
	"example.com",
	"ftp://example.com",
	"file:///x",
	"git@github.com:a/b",
	"not a url",
	" https://x.y",
	"https://x.y ",
	"https://x.y/a b",
	"https:///x",
	"https:example.com",
];

describe("link", () => {
	it.each(ACCEPTED)("accepts %j", (value) => {
		expect(link.safeParse(value).success).toBe(true);
	});

	it.each(REFUSED)("refuses %j with the link message", (value) => {
		const result = link.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});

	it("emits a string with a pattern", () => {
		const emitted = z.toJSONSchema(link) as { type: string; pattern?: string; format?: string };
		expect(emitted.type).toBe("string");
		expect(typeof emitted.pattern).toBe("string");
		expect(emitted.format).toBeUndefined();
	});

	it.each([...ACCEPTED, ...REFUSED])("the emitted pattern agrees with the schema on %j", (value) => {
		const emitted = z.toJSONSchema(link) as { pattern: string };
		expect(new RegExp(emitted.pattern, "u").test(value)).toBe(link.safeParse(value).success);
	});
});
