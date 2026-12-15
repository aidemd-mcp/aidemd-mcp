import type { AllowReason, AllowedFolder } from "@/types/readAccess/index.js";

/** The reasons a folder can be allowed for; a reason added to `AllowReason` and missing here, or a key here that is not a reason, fails to compile. */
const KNOWN_REASONS = Object.freeze({
	"system-root": true,
	"system-component": true,
	contract: true,
	"user-request": true,
} as const satisfies Record<AllowReason, true>);

/** True only for an own key of `KNOWN_REASONS`, so inherited names such as `toString` are not reasons. */
function isKnownReason(reason: string): reason is AllowReason {
	return Object.hasOwn(KNOWN_REASONS, reason);
}

/**
 * Builds the entry an allow keeps for a folder from the caller's label, reason and details.
 * Answers `unknown-reason` when `reason` is not one of the known reasons, `missing-details` when a
 * `user-request` carries no details or only whitespace, and otherwise the entry: `label` and `reason`
 * as given, `details` exactly as given (untrimmed) when present and left out when absent.
 */
export default function buildEntry({
	label,
	reason,
	details,
}: {
	label: string;
	reason: string;
	details?: string;
}): { kind: "entry"; entry: AllowedFolder } | { kind: "unknown-reason" } | { kind: "missing-details" } {
	if (!isKnownReason(reason)) return { kind: "unknown-reason" };
	if (reason === "user-request") {
		if (details === undefined || details.trim() === "") return { kind: "missing-details" };
		return { kind: "entry", entry: { label, reason, details } };
	}
	if (details === undefined) return { kind: "entry", entry: { label, reason } };
	return { kind: "entry", entry: { label, reason, details } };
}
