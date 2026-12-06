import type { ObserverEvent, OrchestrationBeganEvent } from "@/types/index.js";

/** The kanban tag the newest `orchestration_began` event reported, if any session reported one. */
export default function findKanbanTag({ events }: { events: ObserverEvent[] }): string | undefined {
	let newest: OrchestrationBeganEvent | null = null;
	for (const event of events) {
		if (event.kind === "orchestration_began" && event.kanbanTag && (newest === null || event.ts > newest.ts)) newest = event;
	}
	return newest?.kanbanTag;
}
