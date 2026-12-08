import { describe, it, expect } from "vitest";
import describeGlobalPackage from "./index.js";

describe("describeGlobalPackage", () => {
	it("shows installed as the name and state only, dropping the entry", () => {
		expect(describeGlobalPackage({ state: "installed", entry: "/e/index.js" })).toEqual({ name: "@aidemd-mcp/aidemd-mcp", state: "installed" });
	});

	it("shows missing with the install command, dropping root and formerName", () => {
		const status = describeGlobalPackage({ state: "missing", root: "/g", installCommand: "npm i -g --force x", formerName: "@aidemd-mcp/server" });

		expect(status).toEqual({ name: "@aidemd-mcp/aidemd-mcp", state: "missing", installCommand: "npm i -g --force x" });
	});

	it("shows unchecked with the reason and no install command", () => {
		const status = describeGlobalPackage({ state: "unchecked", reason: "npm could not be run" });

		expect(status).toEqual({ name: "@aidemd-mcp/aidemd-mcp", state: "unchecked", reason: "npm could not be run" });
	});
});
