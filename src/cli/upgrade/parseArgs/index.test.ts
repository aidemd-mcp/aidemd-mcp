import { describe, expect, it } from "vitest";
import parseArgs from "./index.js";

const TO_MESSAGE = "--to takes a version such as 0.27.0, or latest.";

describe("parseArgs", () => {
	it.each([
		[[], { kind: "run", target: "latest", inPlace: false }],
		[["--in-place"], { kind: "run", target: "latest", inPlace: true }],
		[["--to", "0.27.0", "--in-place"], { kind: "run", target: "0.27.0", inPlace: true }],
		[["--in-place", "--to", "0.27.0"], { kind: "run", target: "0.27.0", inPlace: true }],
		[["--to", "latest"], { kind: "run", target: "latest", inPlace: false }],
		[["--to", "1.2.3-rc.1"], { kind: "run", target: "1.2.3-rc.1", inPlace: false }],
	])("reads %j", (args, expected) => {
		expect(parseArgs(args)).toEqual(expected);
	});

	it.each([
		[["--to"]],
		[["--to", "0.27"]],
		[["--to", "^0.27.0"]],
		[["--to", "0.27.0 && echo x"]],
		[["--to", "--in-place"]],
	])("rejects the bad --to value in %j", (args) => {
		expect(parseArgs(args)).toEqual({ kind: "invalid", message: TO_MESSAGE });
	});

	it.each([
		[["--to", "0.27.0", "--to", "0.28.0"], "--to was given more than once."],
		[["--in-place", "--in-place"], "--in-place was given more than once."],
		[["0.27.0"], 'Unknown argument "0.27.0".'],
		[["--force"], 'Unknown argument "--force".'],
	])("rejects %j", (args, message) => {
		expect(parseArgs(args)).toEqual({ kind: "invalid", message });
	});

	it("lets --help win anywhere", () => {
		expect(parseArgs(["--to", "bad", "--help"])).toEqual({ kind: "help" });
	});
});
