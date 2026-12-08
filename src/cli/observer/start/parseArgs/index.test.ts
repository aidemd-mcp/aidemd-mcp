import { describe, expect, it } from "vitest";
import parseArgs from "./index.js";

describe("parseArgs", () => {
	it("treats no arguments as a foreground run with no port", () => {
		expect(parseArgs([])).toEqual({ kind: "run", detach: false });
	});

	it("accepts a valid port", () => {
		expect(parseArgs(["--port", "41234"])).toEqual({ kind: "run", detach: false, port: 41234 });
		expect(parseArgs(["--port", "65535"])).toEqual({ kind: "run", detach: false, port: 65535 });
	});

	it("accepts --detach alone and with --port in either order", () => {
		expect(parseArgs(["--detach"])).toEqual({ kind: "run", detach: true });
		expect(parseArgs(["--detach", "--port", "31000"])).toEqual({ kind: "run", detach: true, port: 31000 });
		expect(parseArgs(["--port", "31000", "--detach"])).toEqual({ kind: "run", detach: true, port: 31000 });
	});

	it("rejects --port with no value", () => {
		expect(parseArgs(["--port"])).toEqual({ kind: "invalid", message: "--port needs a value." });
	});

	it.each(["abc", "0", "70000", "65536", "12.5", "-1"])("rejects --port %s naming it", (value) => {
		const result = parseArgs(["--port", value]);
		expect(result).toMatchObject({ kind: "invalid" });
		expect(result.kind === "invalid" && result.message).toContain(value);
	});

	it.each([
		[["--port", "1", "--port", "2"], "--port was given more than once."],
		[["--detach", "--detach"], "--detach was given more than once."],
	])("rejects %j", (args, message) => {
		expect(parseArgs(args)).toEqual({ kind: "invalid", message });
	});

	it.each([
		[["--kanban", "x"], "--kanban"],
		[["--brain", "x"], "--brain"],
		[["--host", "x", "--port", "1"], "--host"],
		[["--port", "1", "extra"], "extra"],
	])("rejects %j as an unknown argument naming it", (args, offender) => {
		expect(parseArgs(args)).toEqual({ kind: "invalid", message: `Unknown argument "${offender}".` });
	});

	it("lets --help win anywhere", () => {
		expect(parseArgs(["--port", "abc", "--help"])).toEqual({ kind: "help" });
		expect(parseArgs(["--help", "--bogus"])).toEqual({ kind: "help" });
	});
});
