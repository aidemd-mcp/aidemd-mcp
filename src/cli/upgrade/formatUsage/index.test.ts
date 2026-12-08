import { describe, expect, it } from "vitest";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import formatUsage from "./index.js";

describe("formatUsage", () => {
	const usage = formatUsage();

	it("names the command, both flags and the package", () => {
		expect(usage).toContain("Usage: aidemd-mcp upgrade [--to <version>] [--in-place]");
		expect(usage).toContain(aidePackage.name);
	});

	it("names the manual switch and the exit codes", () => {
		expect(usage).toContain("aidemd-mcp observer stop, then aidemd-mcp observer start");
		expect(usage).toContain("Exit codes: 0 installed (and switched), 1 not installed, not verified or not switched, 2 usage.");
	});
});
