import { describe, it, expect } from "vitest";
import planInstallInstruction from "./index.js";

describe("planInstallInstruction", () => {
	it("returns undefined when the package is installed", () => {
		const instruction = planInstallInstruction({ name: "example-pkg", state: "installed" });

		expect(instruction).toBeUndefined();
	});

	it("names the install command from the input when the package is missing", () => {
		const instruction = planInstallInstruction({ name: "example-pkg", state: "missing", installCommand: "npm i -g example-pkg" });

		expect(instruction).toBe(
			"The aide server is not installed globally. Run `npm i -g example-pkg` via Bash before merging this prescription. If the install fails, tell the user and do not merge the entry.",
		);
	});

	it("holds the entry back and names no install command when the check could not run", () => {
		const instruction = planInstallInstruction({ name: "example-pkg", state: "unchecked", reason: "npm could not be run" });

		expect(instruction).toBe(
			"Whether the aide server is installed globally could not be checked (npm could not be run), so this entry may name a command this machine lacks. Do not merge it now: tell the user, and merge it only after a later call reports the package installed.",
		);
		expect(instruction).not.toMatch(/npm i/);
		expect(instruction).not.toMatch(/Run `/);
	});
});
