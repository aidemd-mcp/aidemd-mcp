import type { CodeList } from "@aidemd-mcp/service-result";

/** The system specification graph services' failures, each with its fixed end-user text; a code is added only when a system service needs it. */
export default Object.freeze({
	NOT_A_SYSTEM_PROJECT: { en: "Not a system specification project: its .aide folder holds no system.aide." },
} as const) satisfies CodeList;
