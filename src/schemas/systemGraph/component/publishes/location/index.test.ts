import { describe, it, expect } from "vitest";
import * as z from "zod";
import location from "./index.js";

const MESSAGE = "must be a registry and a package name with no version, such as npm:@aidemd-mcp/system-specification-graph-contract";

const ACCEPTED = [
	"npm:@aidemd-mcp/system-specification-graph-contract",
	"npm:zod",
	"pypi:zope.interface",
	"crates:serde_json",
	"nuget:Newtonsoft.Json",
	"go:github.com/a/b",
	"maven:org.apache.commons/commons-lang3",
];

const REFUSED = [
	"",
	"npm",
	"npm:",
	"zod",
	"@aidemd-mcp/x",
	"npm:zod@4.6.7",
	"npm:@a/b@1.0.0",
	"npm:@a/b@latest",
	"npm:@a",
	"npm:@a/",
	"npm:zod:4.6.7",
	"pypi:flask==3.0",
	"npm:zod#v4",
	"npm:^1",
	"npm:a b",
	" npm:zod",
	"npm:zod ",
	"NPM:zod",
	"https://www.npmjs.com/package/zod",
	"git@github.com:a/b",
	"npm:./local",
	"npm:../x",
	"npm:a//b",
	"npm:a/",
	"C:/x",
];

const emitted = z.toJSONSchema(location) as { pattern: string };
const emittedPattern = new RegExp(emitted.pattern, "u");

describe("location", () => {
	it.each(ACCEPTED)("accepts %j", (value) => {
		expect(location.safeParse(value).success).toBe(true);
	});

	it.each(REFUSED)("refuses %j with the location message", (value) => {
		const result = location.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});

	it.each([...ACCEPTED, ...REFUSED])("emits a pattern that agrees with the schema on %j", (value) => {
		expect(emittedPattern.test(value)).toBe(location.safeParse(value).success);
	});

	it("carries no id", () => {
		expect(z.globalRegistry.get(location)?.id).toBeUndefined();
	});
});
