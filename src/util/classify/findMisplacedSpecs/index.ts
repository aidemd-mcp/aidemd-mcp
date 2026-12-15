import type { AideFile, ProjectType, ValidationWarning } from "@/types/index.js";
import isComponentChain from "./isComponentChain/index.js";

const SYSTEM_SPEC_PATH = ".aide/system.aide";

const SYSTEM_MESSAGE =
	"A system spec belongs only at .aide/system.aide, the root of a system documentation project.";
const COMPONENT_IN_APP_MESSAGE =
	"A component spec belongs only in a system documentation project, one whose .aide folder holds system.aide.";
const COMPONENT_OFF_CHAIN_MESSAGE =
	"A component spec belongs in the component folder chain: component/<name>/component.aide, nesting as component/<name>/component/<name>/component.aide.";

/**
 * Report system and component specs that sit where they do not belong, so a misfiled spec is
 * caught by the health check instead of silently ignored by the system tools.
 *
 * The placement rule: a system spec belongs only at .aide/system.aide; a component spec belongs
 * only in a system project, in a folder that is component/<name> repeated one or more times. One
 * `misplaced-spec` finding per file, at the file's own path. Every other file kind is ignored.
 *
 * `files` is the (possibly scoped) file list; the project type comes from the caller. Pure: no
 * filesystem access.
 */
export default function findMisplacedSpecs({
	files,
	projectType,
}: {
	files: AideFile[];
	projectType: ProjectType;
}): ValidationWarning[] {
	const warnings: ValidationWarning[] = [];

	for (const file of files) {
		const message = judgePlacement({ file, projectType });
		if (message) warnings.push({ kind: "misplaced-spec", path: file.relativePath, message });
	}

	return warnings;
}

/** The finding message for a misplaced system or component spec, or null when it is placed correctly or is another kind. */
function judgePlacement({ file, projectType }: { file: AideFile; projectType: ProjectType }): string | null {
	if (file.type === "system") return file.relativePath === SYSTEM_SPEC_PATH ? null : SYSTEM_MESSAGE;
	if (file.type !== "component") return null;
	if (projectType === "app") return COMPONENT_IN_APP_MESSAGE;

	const folder = file.relativePath.split("/").slice(0, -1).join("/");
	return isComponentChain(folder) ? null : COMPONENT_OFF_CHAIN_MESSAGE;
}
