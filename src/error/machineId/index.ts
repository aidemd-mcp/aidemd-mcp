import type { CodeList } from "@aidemd-mcp/service-result";

/** The machine id service's failures, each with its fixed end-user text; a code is added only when that service needs it. */
export default Object.freeze({
	UNREADABLE: { en: "This machine's AIDE id file could not be read. AIDE never replaces it: check that the file can be opened, then try again." },
	BROKEN: { en: "This machine's AIDE id file does not hold exactly one id, so AIDE will not use or replace it. Put back the id it held, then try again." },
	NOT_CREATED: { en: "This machine's AIDE id could not be created in AIDE's per-user folder. Check that the folder can be written, then try again." },
} as const) satisfies CodeList;
