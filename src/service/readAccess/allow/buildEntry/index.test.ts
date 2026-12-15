import { describe, it, expect } from "vitest";
import ServiceError from "@/error/index.js";
import type { AllowReason } from "@/types/readAccess/index.js";
import buildEntry from "./index.js";

/** The test's own list of the reasons, checked against `AllowReason` like the module's, so a new reason fails to compile here too. */
const REASONS = Object.freeze({
	"system-root": true,
	"system-component": true,
	contract: true,
	"user-request": true,
} as const satisfies Record<AllowReason, true>);

const reasons = Object.keys(REASONS) as AllowReason[];

describe("buildEntry", () => {
	it.each(["system-root", "system-component", "contract"] as const)("builds an entry for %s without details", (reason) => {
		const result = buildEntry({ label: "Brain", reason });
		expect(result).toEqual({ kind: "entry", entry: { label: "Brain", reason } });
		if (result.kind === "entry") expect("details" in result.entry).toBe(false);
	});

	it.each(["system-root", "system-component", "contract"] as const)("keeps details given with %s", (reason) => {
		expect(buildEntry({ label: "Brain", reason, details: "why" })).toEqual({
			kind: "entry",
			entry: { label: "Brain", reason, details: "why" },
		});
	});

	it("builds a user-request entry with its details", () => {
		expect(buildEntry({ label: "Notes", reason: "user-request", details: "read my notes" })).toEqual({
			kind: "entry",
			entry: { label: "Notes", reason: "user-request", details: "read my notes" },
		});
	});

	it("keeps details exactly as given, untrimmed", () => {
		const result = buildEntry({ label: "Notes", reason: "user-request", details: "  read my notes \n" });
		expect(result).toEqual({
			kind: "entry",
			entry: { label: "Notes", reason: "user-request", details: "  read my notes \n" },
		});
	});

	it.each([
		["absent", undefined],
		["empty", ""],
		["whitespace only", "  \t\n "],
	])("refuses a user-request with details %s", (_name, details) => {
		expect(buildEntry({ label: "Notes", reason: "user-request", details })).toEqual({ kind: "missing-details" });
	});

	it.each(["nonsense", "", "System-Root", "toString", "__proto__", "constructor", "hasOwnProperty"])(
		"answers unknown-reason for %j",
		(reason) => {
			expect(buildEntry({ label: "x", reason, details: "d" })).toEqual({ kind: "unknown-reason" });
		},
	);

	it.each(reasons)("accepts %s, and UNKNOWN_REASON's text names it as a whole token", (reason) => {
		const built = buildEntry({ label: "x", reason, details: "d" });
		expect(built.kind).toBe("entry");
		const text = ServiceError.error.readAccess.UNKNOWN_REASON.details.en;
		const token = new RegExp(`(?<![A-Za-z0-9-])${reason}(?![A-Za-z0-9-])`);
		expect(text).toMatch(token);
	});
});
