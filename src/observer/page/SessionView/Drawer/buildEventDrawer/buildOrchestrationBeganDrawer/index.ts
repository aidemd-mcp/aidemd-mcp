import type { OrchestrationBeganEvent } from "@/types/index.js";
import formatClock from "@/observer/page/shared/formatClock/index.js";
import type { DrawerBlockModel, DrawerContext, DrawerModel } from "@/observer/page/types/index.js";

/** An orchestration start's drawer: kind `Session started`, `Session HH:MM`, and what the session reported (project root, kanban tag), each only when it did. */
export default function buildOrchestrationBeganDrawer({
	event,
	context,
}: {
	event: OrchestrationBeganEvent;
	context: DrawerContext;
}): DrawerModel {
	const reported = [
		{ key: "Project root", value: event.projectRoot },
		{ key: "Kanban tag", value: event.kanbanTag },
	].flatMap(({ key, value }) => (value === undefined ? [] : [{ key, value, mono: true }]));
	const blocks: DrawerBlockModel[] = reported.length === 0 ? [] : [{ heading: "Reported", icon: "power", badge: null, type: "kv", rows: reported }];
	return {
		kind: "Session started",
		title: `Session ${formatClock({ iso: event.ts, now: context.now }).clock}`,
		titleMono: false,
		meta: null,
		blocks,
	};
}
