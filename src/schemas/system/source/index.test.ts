import { describe, it, expect } from "vitest";
import sourceSchema from "./index.js";

const MESSAGE = "must be a repository URL such as https://host/owner/repo or git@host:owner/repo, not a local folder or a package name";

describe("sourceSchema", () => {
	it("accepts a repository URL", () => {
		expect(sourceSchema.safeParse("https://github.com/aidemd-mcp/aidemd-supervisor").success).toBe(true);
	});

	it.each(["../aidemd-mcp", "@aidemd-mcp/aidemd-mcp"])("rejects %s with the repository message", (value) => {
		const result = sourceSchema.safeParse(value);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGE);
	});
});
