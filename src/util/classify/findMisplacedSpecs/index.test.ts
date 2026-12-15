import { describe, it, expect } from "vitest";
import type { AideFile, AideFileType } from "@/types/index.js";
import findMisplacedSpecs from "./index.js";

const SYSTEM_MESSAGE =
	"A system spec belongs only at .aide/system.aide, the root of a system documentation project.";
const COMPONENT_IN_APP_MESSAGE =
	"A component spec belongs only in a system documentation project, one whose .aide folder holds system.aide.";
const COMPONENT_OFF_CHAIN_MESSAGE =
	"A component spec belongs in the component folder chain: component/<name>/component.aide, nesting as component/<name>/component/<name>/component.aide.";

function makeFile(type: AideFileType, relativePath: string): AideFile {
	return { path: `/proj/${relativePath}`, relativePath, type, summary: "" };
}

describe("findMisplacedSpecs", () => {
	it("reports nothing for a well-formed system project", () => {
		const files = [
			makeFile("system", ".aide/system.aide"),
			makeFile("component", "component/a/component.aide"),
			makeFile("component", "component/a/component/b/component.aide"),
		];

		expect(findMisplacedSpecs({ files, projectType: "system" })).toEqual([]);
	});

	it("reports four misplaced specs in a system project, in input order", () => {
		const files = [
			makeFile("component", "component/component.aide"),
			makeFile("component", "component/a/sub/component.aide"),
			makeFile("component", ".aide/component.aide"),
			makeFile("system", "docs/system.aide"),
		];

		expect(findMisplacedSpecs({ files, projectType: "system" })).toEqual([
			{ kind: "misplaced-spec", path: "component/component.aide", message: COMPONENT_OFF_CHAIN_MESSAGE },
			{ kind: "misplaced-spec", path: "component/a/sub/component.aide", message: COMPONENT_OFF_CHAIN_MESSAGE },
			{ kind: "misplaced-spec", path: ".aide/component.aide", message: COMPONENT_OFF_CHAIN_MESSAGE },
			{ kind: "misplaced-spec", path: "docs/system.aide", message: SYSTEM_MESSAGE },
		]);
	});

	it("reports a component spec in an app project wherever it sits", () => {
		const files = [makeFile("component", "component/a/component.aide")];

		expect(findMisplacedSpecs({ files, projectType: "app" })).toEqual([
			{ kind: "misplaced-spec", path: "component/a/component.aide", message: COMPONENT_IN_APP_MESSAGE },
		]);
	});

	it("reports a system spec outside .aide/system.aide in an app project", () => {
		const files = [makeFile("system", "src/system.aide")];

		expect(findMisplacedSpecs({ files, projectType: "app" })).toEqual([
			{ kind: "misplaced-spec", path: "src/system.aide", message: SYSTEM_MESSAGE },
		]);
	});

	it.each<AideFileType>(["intent", "research", "plan", "todo"])("ignores %s files in odd places", (type) => {
		const files = [makeFile(type, "component/odd/place/file.aide"), makeFile(type, "docs/file.aide")];

		expect(findMisplacedSpecs({ files, projectType: "system" })).toEqual([]);
		expect(findMisplacedSpecs({ files, projectType: "app" })).toEqual([]);
	});
});
