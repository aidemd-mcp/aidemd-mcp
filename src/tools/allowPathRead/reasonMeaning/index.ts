import type { AllowReason } from "@/types/readAccess/index.js";

/** What each reason for allowing a folder means, for the tool's advertisement. The type makes a missing or extra reason a compile error. */
export default Object.freeze({
	"system-root": "the project that describes a system this project belongs to (its .aide folder holds system.aide)",
	"system-component": "the project of another component of that system",
	contract: "the folder of a contract this project publishes or uses",
	"user-request": "the user asked for this folder to be read; details must hold their request",
} as const satisfies Record<AllowReason, string>);
