import { describe, it, expect } from "vitest";
import ServiceError, { type ErrorCode, type ServiceResult } from "./index.js";
import machineIdList from "./machineId/index.js";
import readAccessList from "./readAccess/index.js";
import sharedList from "./shared/index.js";
import systemGraphList from "./systemGraph/index.js";

const readAccessTexts = [
	["NOT_A_FOLDER", "Not allowed: the path is not an existing folder."],
	["INSIDE_PROJECT", "Not allowed: the folder is inside the current project, which can be read already."],
	["CONTAINS_PROJECT", "Not allowed: the folder holds the current project, so allowing it would open every folder beside the project too. Allow the outside folder you need instead."],
	["UNKNOWN_REASON", "Not allowed: the reason is not a known one. Use system-root, system-component, contract or user-request."],
	["MISSING_DETAILS", "Not allowed: a user-request allow needs details holding the user's own request."],
	["NOT_RECORDED", "Not allowed: the allow could not be recorded in the session log, so it was not kept."],
] as const;

const machineIdTexts = [
	["UNREADABLE", "This machine's AIDE id file could not be read. AIDE never replaces it: check that the file can be opened, then try again."],
	["BROKEN", "This machine's AIDE id file does not hold exactly one id, so AIDE will not use or replace it. Put back the id it held, then try again."],
	["NOT_CREATED", "This machine's AIDE id could not be created in AIDE's per-user folder. Check that the folder can be written, then try again."],
] as const;

const systemGraphTexts = [
	["NOT_A_SYSTEM_PROJECT", "Not a system specification project: its .aide folder holds no system.aide."],
] as const;

describe("the app's entry map", () => {
	it("holds UNEXPECTED at the top and one key per domain, nothing else", () => {
		expect(Object.keys(ServiceError.error).sort()).toEqual(["UNEXPECTED", "machineId", "readAccess", "shared", "systemGraph"]);
		expect(ServiceError.error.UNEXPECTED).toEqual({ code: "UNEXPECTED", details: { en: "Unexpected error" } });
	});

	it("gives readAccess its six codes in list order and shared none", () => {
		expect(Object.keys(ServiceError.error.readAccess)).toEqual(readAccessTexts.map(([code]) => code));
		expect(Object.keys(ServiceError.error.shared)).toEqual([]);
	});

	it.each(readAccessTexts)("maps %s to its fixed English text and nothing else", (code, text) => {
		const entries = ServiceError.error.readAccess as unknown as Record<string, unknown>;
		expect(entries[code]).toEqual({ code, details: { en: text } });
	});

	it("gives machineId its three codes in list order", () => {
		expect(Object.keys(ServiceError.error.machineId)).toEqual(machineIdTexts.map(([code]) => code));
		expect(Object.keys(machineIdList)).toEqual(["UNREADABLE", "BROKEN", "NOT_CREATED"]);
	});

	it.each(machineIdTexts)("maps machineId %s to its fixed English text and nothing else", (code, text) => {
		const entries = ServiceError.error.machineId as unknown as Record<string, unknown>;
		expect(entries[code]).toEqual({ code, details: { en: text } });
	});

	it("gives systemGraph exactly the codes of its table, in order", () => {
		expect(Object.keys(ServiceError.error.systemGraph)).toEqual(systemGraphTexts.map(([code]) => code));
	});

	it.each(systemGraphTexts)("maps %s to its fixed English text and nothing else", (code, text) => {
		const entries = ServiceError.error.systemGraph as unknown as Record<string, unknown>;
		expect(entries[code]).toEqual({ code, details: { en: text } });
	});

	it("keeps every readAccess and systemGraph text free of placeholders and values", () => {
		for (const [, text] of readAccessTexts) expect(text).not.toMatch(/[<>{}$]/);
		for (const entry of Object.values(ServiceError.error.readAccess)) expect(entry.details.en).not.toMatch(/[<>{}$]/);
		for (const [, text] of systemGraphTexts) expect(text).not.toMatch(/[<>{}$]/);
		for (const entry of Object.values(ServiceError.error.systemGraph)) expect(entry.details.en).not.toMatch(/[<>{}$]/);
	});

	it("is frozen at every level", () => {
		expect(Object.isFrozen(ServiceError.error)).toBe(true);
		expect(Object.isFrozen(ServiceError.error.readAccess)).toBe(true);
		expect(Object.isFrozen(ServiceError.error.shared)).toBe(true);
		expect(Object.isFrozen(ServiceError.error.systemGraph)).toBe(true);
		for (const entry of [...Object.values(ServiceError.error.readAccess), ...Object.values(ServiceError.error.systemGraph)]) {
			expect(Object.isFrozen(entry)).toBe(true);
			expect(Object.isFrozen(entry.details)).toBe(true);
		}
		expect(Object.isFrozen(readAccessList)).toBe(true);
		expect(Object.isFrozen(sharedList)).toBe(true);
		expect(Object.isFrozen(systemGraphList)).toBe(true);
	});

	it("refuses an added, overwritten, deleted or replaced entry and stays unchanged", () => {
		const before = JSON.stringify(ServiceError.error);
		const map = ServiceError.error as unknown as Record<string, unknown>;
		const shared = map.shared as Record<string, unknown>;
		const readAccess = map.readAccess as Record<string, { details: { en: string } } | unknown>;
		const notAFolder = readAccess.NOT_A_FOLDER as { details: { en: string } };
		expect(() => { shared.NEW = { code: "NEW", details: { en: "x" } }; }).toThrow(TypeError);
		expect(() => { readAccess.NOT_A_FOLDER = { code: "X", details: { en: "x" } }; }).toThrow(TypeError);
		expect(() => { notAFolder.details.en = "changed"; }).toThrow(TypeError);
		expect(() => { delete readAccess.NOT_A_FOLDER; }).toThrow(TypeError);
		expect(() => { map.UNEXPECTED = { code: "X", details: { en: "x" } }; }).toThrow(TypeError);
		expect(JSON.stringify(ServiceError.error)).toBe(before);
	});
});

describe("an error created from an entry", () => {
	it("is an Error carrying the entry's code, details and text, with the given context", () => {
		const entry = ServiceError.error.readAccess.NOT_RECORDED;
		const context = { logged: "write-failed" };
		const err = new ServiceError(entry, { context });
		expect(err).toBeInstanceOf(ServiceError);
		expect(err).toBeInstanceOf(Error);
		expect(err.code).toBe("NOT_RECORDED");
		expect(err.details).toEqual(entry.details);
		expect(err.message).toBe(entry.details.en);
		expect(err.context).toBe(context);
	});

	it("puts only code, message and details on the wire", () => {
		const entry = ServiceError.error.readAccess.NOT_RECORDED;
		const err = new ServiceError(entry, { context: { logged: "write-failed" } });
		const wire = JSON.parse(JSON.stringify(err)) as Record<string, unknown>;
		expect(Object.keys(wire).sort()).toEqual(["code", "details", "message"]);
		expect(wire).toEqual({ code: "NOT_RECORDED", message: entry.details.en, details: entry.details });
	});

	it("works with no options and then has no context", () => {
		const entry = ServiceError.error.readAccess.NOT_RECORDED;
		const err = new ServiceError(entry);
		expect(err.code).toBe("NOT_RECORDED");
		expect(err.details).toEqual(entry.details);
		expect(err.message).toBe(entry.details.en);
		expect("context" in err).toBe(false);
	});
});

describe("from(thrown)", () => {
	it("wraps anything thrown as UNEXPECTED with fixed text and the thrown error as cause", () => {
		const thrown = new Error("boom");
		const err = ServiceError.from(thrown);
		expect(err).toBeInstanceOf(ServiceError);
		expect(err.code).toBe("UNEXPECTED");
		expect(err.message).toBe("Unexpected error");
		expect(err.details).toEqual({ en: "Unexpected error" });
		expect(err.cause).toBe(thrown);
		expect(JSON.stringify(err.toJSON())).not.toContain("boom");
	});

	it("uses the given fallback entry and keeps the thrown value as cause", () => {
		const thrown = new Error("boom");
		const entry = ServiceError.error.readAccess.NOT_RECORDED;
		const err = ServiceError.from(thrown, entry);
		expect(err.code).toBe("NOT_RECORDED");
		expect(err.message).toBe(entry.details.en);
		expect(err.cause).toBe(thrown);
	});
});

describe("run-time refusals for plain JS callers", () => {
	it("refuses a bare string code", () => {
		const Loose = ServiceError as unknown as new (entry: unknown) => unknown;
		expect(() => new Loose("NOT_A_FOLDER")).toThrow(TypeError);
	});

	it("refuses a hand-written look-alike entry that is not the map's own object", () => {
		const Loose = ServiceError as unknown as new (entry: unknown) => unknown;
		expect(() => new Loose({ code: "NOT_A_FOLDER", details: { en: "x" } })).toThrow(TypeError);
	});

	it("refuses a details option alongside a valid entry", () => {
		const Loose = ServiceError as unknown as new (entry: unknown, options: unknown) => unknown;
		expect(() => new Loose(ServiceError.error.readAccess.NOT_A_FOLDER, { details: { en: "x" } })).toThrow(TypeError);
	});

	it("refuses a second define", () => {
		const Loose = ServiceError as unknown as { define: (lists: unknown) => unknown };
		expect(() => Loose.define({})).toThrow(TypeError);
	});
});

/** Compile-time checks: never called; `tsc --noEmit` fails if an accepted case stops compiling or a refusal starts to. */
function typedEntryChecks(err: unknown): void {
	const notAFolder: ServiceResult<null, ErrorCode<"readAccess">> = {
		error: new ServiceError(ServiceError.error.readAccess.NOT_A_FOLDER),
	};
	const wrapped: ServiceResult<null, ErrorCode<"readAccess">> = { error: ServiceError.from(err) };
	const success: ServiceResult<null, ErrorCode<"readAccess">> = { data: null };
	const unexpected: ErrorCode<"readAccess"> = "UNEXPECTED";
	const notASystemGraphProject: ServiceResult<null, ErrorCode<"systemGraph">> = {
		error: new ServiceError(ServiceError.error.systemGraph.NOT_A_SYSTEM_PROJECT, { context: { root: "/x" } }),
	};
	const systemGraphUnexpected: ErrorCode<"systemGraph"> = "UNEXPECTED";
	void [notAFolder, wrapped, success, unexpected, notASystemGraphProject, systemGraphUnexpected];

	// @ts-expect-error a misspelled systemGraph code does not compile
	void ServiceError.error.systemGraph.NOT_A_SYSTEM_PROJCT;
	// @ts-expect-error a readAccess code is not a systemGraph code
	const notSystemGraph: ErrorCode<"systemGraph"> = "NOT_A_FOLDER";
	// @ts-expect-error a systemGraph code is not a readAccess code
	const notReadAccess: ErrorCode<"readAccess"> = "NOT_A_SYSTEM_PROJECT";
	void [notSystemGraph, notReadAccess];

	// @ts-expect-error a misspelled code does not compile
	void ServiceError.error.readAccess.NOT_A_FOLDR;
	// @ts-expect-error a misspelled domain does not compile
	void ServiceError.error.readAces;
	// @ts-expect-error a misspelled domain in the type does not compile
	type MisspelledDomain = ErrorCode<"readAces">;
	// @ts-expect-error a code no list holds does not compile
	const nope: ErrorCode<"readAccess"> = "NOPE";
	void nope;
	// @ts-expect-error a bare string is refused by the constructor
	void new ServiceError("NOT_A_FOLDER");
	// @ts-expect-error a details option is refused
	void new ServiceError(ServiceError.error.readAccess.NOT_A_FOLDER, { details: { en: "x" } });
	// @ts-expect-error a bare-string fallback is refused
	void ServiceError.from(err, "ANYTHING");
	// @ts-expect-error the 0.2.0 code map is gone
	void ServiceError.code;
	// @ts-expect-error the entry map is read-only: no new shared entry
	ServiceError.error.shared.NEW = { code: "NEW", details: { en: "x" } };
	// @ts-expect-error the entry map is read-only: no overwriting an entry
	ServiceError.error.readAccess.NOT_A_FOLDER = { code: "NOT_A_FOLDER", details: { en: "x" } };
	// @ts-expect-error the defined class has no define
	void ServiceError.define({});
}

void typedEntryChecks;
