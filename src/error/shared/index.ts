import type { CodeList } from "@aidemd-mcp/service-result";

/** App-wide failure codes; empty because no service has needed one yet, and it must stay present because `ErrorCode` names it. */
export default Object.freeze({} as const) satisfies CodeList;
