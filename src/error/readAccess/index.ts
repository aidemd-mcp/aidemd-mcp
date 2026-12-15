import type { CodeList } from "@aidemd-mcp/service-result";

/** The read-access service's failures, each with its fixed end-user text; a code is added only when a readAccess service needs it. */
export default Object.freeze({
	NOT_A_FOLDER: { en: "Not allowed: the path is not an existing folder." },
	INSIDE_PROJECT: { en: "Not allowed: the folder is inside the current project, which can be read already." },
	CONTAINS_PROJECT: { en: "Not allowed: the folder holds the current project, so allowing it would open every folder beside the project too. Allow the outside folder you need instead." },
	UNKNOWN_REASON: { en: "Not allowed: the reason is not a known one. Use system-root, system-component, contract or user-request." },
	MISSING_DETAILS: { en: "Not allowed: a user-request allow needs details holding the user's own request." },
	NOT_RECORDED: { en: "Not allowed: the allow could not be recorded in the session log, so it was not kept." },
} as const) satisfies CodeList;
