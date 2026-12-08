import { describe, expect, it } from "vitest";
import parseArgs from "./index.js";

describe("parseArgs", () => {
	it("treats no arguments as a run without force", () => {
		expect(parseArgs([])).toEqual({ kind: "run", force: false });
	});

	it("reads --force", () => {
		expect(parseArgs(["--force"])).toEqual({ kind: "run", force: true });
	});

	it("rejects a repeated --force", () => {
		expect(parseArgs(["--force", "--force"])).toEqual({ kind: "invalid", message: "--force was given more than once." });
	});

	it.each(["now", "--port", "-f"])("rejects %s, naming it", (arg) => {
		expect(parseArgs([arg])).toEqual({ kind: "invalid", message: `Unknown argument "${arg}".` });
	});

	it("lets --help win anywhere", () => {
		expect(parseArgs(["--force", "--help"])).toEqual({ kind: "help" });
		expect(parseArgs(["--bogus", "--help"])).toEqual({ kind: "help" });
	});
});
