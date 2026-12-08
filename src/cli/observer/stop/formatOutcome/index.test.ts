import { describe, expect, it } from "vitest";
import formatOutcome from "./index.js";

const observer = { address: "http://127.0.0.1:24680", port: 24680, token: "secret-token", pid: 4242, version: "0.26.0" };
const HINT = "Run aidemd-mcp observer stop --force to end it, or stop process 4242 by hand.";

describe("formatOutcome", () => {
	it("words not running", () => {
		expect(formatOutcome({ outcome: { kind: "not-running" }, version: "0.27.0" })).toEqual(["Observer not running."]);
	});

	it("words stopped", () => {
		expect(formatOutcome({ outcome: { kind: "stopped", observer }, version: "0.27.0" })).toEqual([
			"Observer stopped: version 0.26.0 (process 4242) at http://127.0.0.1:24680.",
		]);
	});

	it("words ended by force", () => {
		expect(formatOutcome({ outcome: { kind: "forced", observer }, version: "0.27.0" })).toEqual([
			"Observer ended by force: version 0.26.0 (process 4242) at http://127.0.0.1:24680 did not stop within 5 seconds of the stop request.",
		]);
	});

	it.each([
		[
			"timeout",
			[
				"Observer not stopped: version 0.26.0 (process 4242) still runs at http://127.0.0.1:24680 5 seconds after the stop request.",
				HINT,
			],
		],
		[
			"refused",
			[
				"Observer not stopped: version 0.26.0 (process 4242) at http://127.0.0.1:24680 refused the stop request; it stops only for an AIDE newer than this one (0.27.0).",
				HINT,
			],
		],
		[
			"unconfirmed",
			[
				"Observer not ended: process 4242 no longer answers as the recorded observer at http://127.0.0.1:24680, so nothing was ended.",
				"Stop process 4242 by hand if it is still an observer.",
			],
		],
		[
			"survived",
			["Observer not ended: process 4242 still runs after being ended by force.", "Stop process 4242 by hand."],
		],
	] as const)("words stuck for %s on two lines", (reason, lines) => {
		expect(formatOutcome({ outcome: { kind: "stuck", observer, reason }, version: "0.27.0" })).toEqual(lines);
	});

	it("never carries the token", () => {
		const lines = formatOutcome({ outcome: { kind: "stuck", observer, reason: "timeout" }, version: "0.27.0" });
		expect(lines.join("\n")).not.toContain("secret-token");
	});
});
