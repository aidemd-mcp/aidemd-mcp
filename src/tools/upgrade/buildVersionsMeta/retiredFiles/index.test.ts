import { describe, expect, it } from "vitest";
import {
	getCanonicalPath,
	listAgents,
	listMethodologyDocs,
	listReferencePages,
	listSkills,
} from "@/service/install/initContent/index.js";
import RETIRED_FILES from "./index.js";

describe("RETIRED_FILES", () => {
	it("lists the 13 retired command files and the 3 retired session tool pages", () => {
		expect(RETIRED_FILES).toHaveLength(16);
		expect(RETIRED_FILES.filter((entry) => entry.hostDir === "commandDir")).toHaveLength(13);
		expect(RETIRED_FILES.filter((entry) => entry.hostDir === "docHubDir").map((entry) => entry.repoPath)).toEqual([
			".aide/reference/tools/aide_observer_start.md",
			".aide/reference/tools/aide_observer_event.md",
			".aide/reference/tools/aide_observer_end_session.md",
		]);
	});

	it("gives every hostPath a folder segment so removal never targets the framework folder", () => {
		for (const entry of RETIRED_FILES) expect(entry.hostPath).toContain("/");
	});

	it("has a unique repoPath per entry", () => {
		const repoPaths = RETIRED_FILES.map((entry) => entry.repoPath);
		expect(new Set(repoPaths).size).toBe(repoPaths.length);
	});

	it("names no path the package still ships", () => {
		const shipped = new Set(
			[
				...listMethodologyDocs().map((doc) => doc.canonical),
				...listAgents().map((agent) => agent.canonical),
				...listSkills().map((skill) => skill.canonical),
				...listReferencePages().map((page) => page.canonical),
			].map((canonical) => getCanonicalPath(canonical)),
		);
		for (const entry of RETIRED_FILES) expect(shipped.has(entry.repoPath)).toBe(false);
	});
});
