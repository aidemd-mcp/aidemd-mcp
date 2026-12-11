import type { TaskStatus } from "@/service/session/records/shared/schema/index.js";

/**
 * Display label for every task status. Key order is the closed status list's
 * order; `satisfies` makes a status missing here a compile error. This is the
 * one wording of a task status, shared by this history and the page's history.
 * The type-only import keeps zod out of the page bundle.
 */
const TASK_STATUS_LABELS = {
	backlog: "Backlog",
	todo: "Todo",
	"in-progress": "In Progress",
	"in-review": "In Review",
	done: "Done",
	archived: "Archived",
} as const satisfies Record<TaskStatus, string>;

export default TASK_STATUS_LABELS;
