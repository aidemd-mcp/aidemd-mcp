import * as z from "zod";
import { describe, it, expect } from "vitest";
import source from "./index.js";

const MESSAGE = "must be a repository URL such as https://host/owner/repo or git@host:owner/repo, not a local folder or a package name";

const ACCEPTED = [
	"https://github.com/aidemd-mcp/aidemd-supervisor",
	"https://github.com/aidemd-mcp/aidemd-mcp.git",
	"https://gitlab.com/group/sub/repo",
	"http://git.internal/repo",
	"ssh://git@github.com/aidemd-mcp/brain-md.git",
	"git@github.com:aidemd-mcp/brain-md.git",
	"HTTPS://github.com/a/b",
	"git+ssh://git@host/a/b",
	"git://host/a",
	"ssh://git@github.com:22/a/b",
	"https://[::1]/repo",
	"https://host//a",
	"https://host/a?x=1",
];

const REFUSED = [
	"",
	"../aidemd-mcp",
	"./aidemd-mcp",
	"/home/me/aidemd-mcp",
	"~/code/aidemd-mcp",
	"C:\\Code\\aidemd-mcp",
	"C:/Code/aidemd-mcp",
	"\\\\server\\share\\repo",
	"file:///V:/Code/aidemd-mcp",
	"aidemd-mcp",
	"@aidemd-mcp/aidemd-mcp",
	"github:aidemd-mcp/aidemd-mcp",
	"https://github.com",
	"https://github.com/",
	"https://github.com/a b",
	"https://host/?x",
	"https://host/#a",
	"git@github.com:/abs",
	"git@github.com:",
	"ftp://host/a",
	"https:host/a",
	"https://host\\a",
];

describe("source", () => {
	it.each(ACCEPTED)("accepts %j", (value) => {
		expect(source.safeParse(value).success).toBe(true);
	});

	it.each(REFUSED)("refuses %j with the repository message", (value) => {
		const result = source.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});

	it("emits a string with a pattern", () => {
		const emitted = z.toJSONSchema(source) as { type: string; pattern?: string; format?: string };
		expect(emitted.type).toBe("string");
		expect(typeof emitted.pattern).toBe("string");
		expect(emitted.format).toBeUndefined();
	});

	it.each([...ACCEPTED, ...REFUSED])("the emitted pattern agrees with the schema on %j", (value) => {
		const emitted = z.toJSONSchema(source) as { pattern: string };
		expect(new RegExp(emitted.pattern, "u").test(value)).toBe(source.safeParse(value).success);
	});
});
