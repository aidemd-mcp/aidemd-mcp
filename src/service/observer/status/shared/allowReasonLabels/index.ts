import type { AllowReason } from "@/types/readAccess/index.js";

/**
 * Display wording of every reason a folder can be allowed for reading. Key
 * order is the reason type's order; `satisfies` makes a reason missing here a
 * compile error. This is the one wording of an allow reason, shared by this
 * history and the page's history. The type-only import keeps zod and runtime
 * code out of the page bundle.
 */
const ALLOW_REASON_LABELS = {
	"system-root": "system root",
	"system-component": "system component",
	contract: "contract",
	"user-request": "user request",
} as const satisfies Record<AllowReason, string>;

export default ALLOW_REASON_LABELS;
