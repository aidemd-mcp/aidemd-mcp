import type { CodeList } from "@aidemd-mcp/service-result";

/** The read-access service's failures; a code is added only when a readAccess service needs it. */
export default Object.freeze({
	NOT_A_FOLDER: "NOT_A_FOLDER",
	INSIDE_PROJECT: "INSIDE_PROJECT",
	CONTAINS_PROJECT: "CONTAINS_PROJECT",
	UNKNOWN_REASON: "UNKNOWN_REASON",
	MISSING_DETAILS: "MISSING_DETAILS",
	NOT_RECORDED: "NOT_RECORDED",
} as const) satisfies CodeList;
