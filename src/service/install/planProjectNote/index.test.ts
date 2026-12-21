import { describe, it, expect } from "vitest";
import planProjectNote from "./index.js";

const projectRoot = "/work/my-project";
const machineId = "0b7a3c52-6d55-4c3e-9d1a-2f4a9b8c1e10";

describe("planProjectNote", () => {
	it("returns the content-free would-create step on a fresh project", () => {
		const step = planProjectNote({ projectRoot, machineId, fresh: true });

		expect(step).toEqual({
			name: "Project note (brain)",
			status: "would-create",
			category: "brain",
			filePath: projectRoot,
			instructions:
				"Once the brain is seeded and its tools are loaded in this session, make sure this project has its note in the brain: read the project-note guide at projects/guide/project-note.md through the brain's own tools and follow it, recording this project's folder /work/my-project under this machine's id 0b7a3c52-6d55-4c3e-9d1a-2f4a9b8c1e10. If the brain's tools are not loaded in this session, leave this step: the first /aide boot after the restart checks for the note and writes it.",
		});
		expect(step).not.toHaveProperty("content");
	});

	it("returns the exists step with no instructions when the project is not fresh", () => {
		const step = planProjectNote({ projectRoot, machineId, fresh: false });

		expect(step).toEqual({
			name: "Project note (brain)",
			status: "exists",
			category: "brain",
			filePath: projectRoot,
		});
		expect(step).not.toHaveProperty("instructions");
		expect(step).not.toHaveProperty("content");
	});
});
