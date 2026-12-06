import type { ObserverEvent } from "@/types/index.js";

const NOT_ACTIVITY = new Set<ObserverEvent["kind"]>([
	"orchestration_began",
	"prompt",
	"started",
	"closed",
	"reopened",
	"halted",
	"halt_cleared",
	"cleared",
	"compacted",
]);

/**
 * True when any event records more than the orchestration opening, a prompt and the guard's own lines
 * (opened, closed, reopened, held, hold lifted, cleared, compacted), which is where an empty card ends
 * and an idle one begins.
 */
export default function hasActivity({ events }: { events: ObserverEvent[] }): boolean {
	return events.some((event) => !NOT_ACTIVITY.has(event.kind));
}
