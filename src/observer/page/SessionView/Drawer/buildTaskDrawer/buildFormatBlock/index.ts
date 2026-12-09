import type { DrawerBlockModel, TaskNote } from "@/observer/page/types/index.js";

/**
 * The `brain-md format` block of a task drawer: one `field: message` item per reason the board
 * contract gives for the note not matching brain-md's format, in the reader's order, under a
 * `Not brain-md format` warning badge. Null when the task is unreadable or has no reasons.
 */
export default function buildFormatBlock({ task }: { task: TaskNote["task"] }): DrawerBlockModel | null {
	if (task.state !== "readable" || task.contractIssues === undefined || task.contractIssues.length === 0) return null;
	return {
		heading: "brain-md format",
		icon: "error",
		badge: { text: "Not brain-md format", tone: "warn" },
		type: "list",
		items: task.contractIssues.map((issue) => `${issue.field}: ${issue.message}`),
	};
}
