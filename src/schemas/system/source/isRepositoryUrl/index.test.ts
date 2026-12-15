import { describe, it, expect } from "vitest";
import isRepositoryUrl from "./index.js";

describe("isRepositoryUrl", () => {
	it.each([
		"https://github.com/aidemd-mcp/aidemd-supervisor",
		"https://github.com/aidemd-mcp/aidemd-mcp.git",
		"https://gitlab.com/group/sub/repo",
		"http://git.internal/repo",
		"ssh://git@github.com/aidemd-mcp/brain-md.git",
		"git@github.com:aidemd-mcp/brain-md.git",
	])("accepts %s", (value) => {
		expect(isRepositoryUrl(value)).toBe(true);
	});

	it.each([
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
	])("rejects %j", (value) => {
		expect(isRepositoryUrl(value)).toBe(false);
	});
});
