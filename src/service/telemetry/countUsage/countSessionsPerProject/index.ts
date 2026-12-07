import type { SessionEvents } from "../../types/index.js";

/**
 * A session belongs to one project, so this is the per-project session count
 * the contract buckets: one number per distinct `project`, the count of
 * sessions with that project. The project number itself never leaves.
 */
export default function countSessionsPerProject({ sessions }: { sessions: SessionEvents[] }): number[] {
	const perProject = new Map<number, number>();
	for (const { project } of sessions) perProject.set(project, (perProject.get(project) ?? 0) + 1);
	return [...perProject.values()];
}
