import brainContract from "@/service/brainContract/index.js";
import type { InitStep } from "@/types/index.js";

/**
 * Return the planning step that directs the agent to make sure the project has
 * its note in the brain, recording this project's folder under this machine's id.
 *
 * Content-free, like the session record step: the install cannot reach the brain,
 * so it names what to do and where the guide lives rather than writing the note.
 * The guide's path is read from the brain contract, never restated here.
 *
 * - `would-create`: the project is being set up on this run (`fresh`); the step
 *   carries the instruction, including what to do when the brain's tools are
 *   not loaded yet.
 * - `exists`: a later install; the note is left to the first `/aide` boot check.
 *
 * Pure: no filesystem and no brain access.
 */
export default function planProjectNote({
	projectRoot,
	machineId,
	fresh,
}: {
	projectRoot: string;
	machineId: string;
	fresh: boolean;
}): InitStep {
	const name = "Project note (brain)";

	if (!fresh) return { name, status: "exists", category: "brain", filePath: projectRoot };

	const entry = brainContract.find((candidate) => candidate.marker === "project-note");
	if (entry?.role !== "seed") throw new Error('the brain contract has no seed entry with marker "project-note"');

	return {
		name,
		status: "would-create",
		category: "brain",
		filePath: projectRoot,
		instructions: `Once the brain is seeded and its tools are loaded in this session, make sure this project has its note in the brain: read the project-note guide at ${entry.seedPath} through the brain's own tools and follow it, recording this project's folder ${projectRoot} under this machine's id ${machineId}. If the brain's tools are not loaded in this session, leave this step: the first /aide boot after the restart checks for the note and writes it.`,
	};
}
