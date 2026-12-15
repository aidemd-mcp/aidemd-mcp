import { describe, it, expect } from "vitest";
import ServiceError, { type ErrorCode, type ServiceResult } from "./index.js";
import readAccessList from "./readAccess/index.js";
import sharedList from "./shared/index.js";

const readAccessCodes = ["NOT_A_FOLDER", "INSIDE_PROJECT", "CONTAINS_PROJECT", "UNKNOWN_REASON", "MISSING_DETAILS", "NOT_RECORDED"];

describe("the app's code map", () => {
	it("holds UNEXPECTED at the top and one key per domain, nothing else", () => {
		expect(ServiceError.code.UNEXPECTED).toBe("UNEXPECTED");
		expect(Object.keys(ServiceError.code).sort()).toEqual(["UNEXPECTED", "readAccess", "shared"]);
	});

	it("gives readAccess exactly its six codes, each value equal to its key, and shared none", () => {
		expect(Object.keys(ServiceError.code.readAccess)).toEqual(readAccessCodes);
		for (const [key, value] of Object.entries(ServiceError.code.readAccess)) expect(value).toBe(key);
		expect(Object.keys(ServiceError.code.shared)).toEqual([]);
	});

	it("is frozen: the map and each domain", () => {
		expect(Object.isFrozen(ServiceError.code)).toBe(true);
		expect(Object.isFrozen(ServiceError.code.readAccess)).toBe(true);
		expect(Object.isFrozen(ServiceError.code.shared)).toBe(true);
	});

	it("refuses an added, overwritten, deleted or replaced code and stays unchanged", () => {
		const before = JSON.stringify(ServiceError.code);
		const code = ServiceError.code as unknown as Record<string, Record<string, string> | string>;
		const shared = code.shared as Record<string, string>;
		const readAccess = code.readAccess as Record<string, string>;
		expect(() => { shared.NEW = "NEW"; }).toThrow(TypeError);
		expect(() => { readAccess.NOT_A_FOLDER = "X"; }).toThrow(TypeError);
		expect(() => { delete readAccess.NOT_A_FOLDER; }).toThrow(TypeError);
		expect(() => { code.UNEXPECTED = "X"; }).toThrow(TypeError);
		expect(JSON.stringify(ServiceError.code)).toBe(before);
		expect(ServiceError.code.readAccess.NOT_A_FOLDER).toBe("NOT_A_FOLDER");
		expect(ServiceError.code.UNEXPECTED).toBe("UNEXPECTED");
	});

	it("builds from lists that are frozen themselves", () => {
		expect(Object.isFrozen(readAccessList)).toBe(true);
		expect(Object.isFrozen(sharedList)).toBe(true);
	});
});

describe("the app's ServiceError", () => {
	it("is an Error carrying its code, with details.en as the message and only code, message and details on the wire", () => {
		const err = new ServiceError(ServiceError.code.readAccess.NOT_RECORDED, {
			details: { en: "The folder could not be recorded." },
			context: { logged: "write-failed" },
		});
		expect(err).toBeInstanceOf(ServiceError);
		expect(err).toBeInstanceOf(Error);
		expect(err.code).toBe("NOT_RECORDED");
		expect(err.message).toBe("The folder could not be recorded.");
		const wire = JSON.parse(JSON.stringify(err)) as Record<string, unknown>;
		expect(Object.keys(wire).sort()).toEqual(["code", "details", "message"]);
		expect(wire).not.toHaveProperty("context");
	});

	it("wraps anything thrown as the app's class with code UNEXPECTED and the thrown error as cause", () => {
		const thrown = new Error("boom");
		const err = ServiceError.from(thrown);
		expect(err).toBeInstanceOf(ServiceError);
		expect(err.code).toBe("UNEXPECTED");
		expect(err.cause).toBe(thrown);
	});
});

/** Compile-time checks: never called; `tsc --noEmit` fails if an accepted case stops compiling or a refusal starts to. */
function typedCodeChecks(err: unknown): void {
	const notAFolder: ServiceResult<null, ErrorCode<"readAccess">> = {
		error: new ServiceError(ServiceError.code.readAccess.NOT_A_FOLDER, { details: { en: "x" } }),
	};
	const wrapped: ServiceResult<null, ErrorCode<"readAccess">> = { error: ServiceError.from(err) };
	const success: ServiceResult<null, ErrorCode<"readAccess">> = { data: null };
	const unexpected: ErrorCode<"readAccess"> = "UNEXPECTED";
	void [notAFolder, wrapped, success, unexpected];

	// @ts-expect-error a misspelled code does not compile
	void ServiceError.code.readAccess.NOT_A_FOLDR;
	// @ts-expect-error a misspelled domain does not compile
	void ServiceError.code.readAces;
	// @ts-expect-error a misspelled domain in the type does not compile
	type MisspelledDomain = ErrorCode<"readAces">;
	// @ts-expect-error a code no list holds does not compile
	const nope: ErrorCode<"readAccess"> = "NOPE";
	void nope;
	// @ts-expect-error a code no list holds is refused by the constructor
	void new ServiceError("NOPE", { details: { en: "x" } });
	// @ts-expect-error a fallback that is not one of the app's codes is refused
	void ServiceError.from(err, "ANYTHING");
	// @ts-expect-error the code map is read-only: no new shared code
	ServiceError.code.shared.NEW = "NEW";
	// @ts-expect-error the code map is read-only: no overwriting a code
	ServiceError.code.readAccess.NOT_A_FOLDER = "X";
	// @ts-expect-error the defined class has no define
	void ServiceError.define({});
	// @ts-expect-error details need an English text
	void new ServiceError(ServiceError.code.readAccess.NOT_A_FOLDER, { details: { fr: "x" } });
}

void typedCodeChecks;
