import type { KnownLists, MisplacedFile, ReadFile, Reading, SourceFile, UnreadableFolder } from "@/types/systemGraph/read/index.js";
import buildGraph from "./buildGraph/index.js";
import checkDeadLetters from "./checkDeadLetters/index.js";
import checkFolders from "./checkFolders/index.js";
import checkPlacement from "./checkPlacement/index.js";
import checkReferences from "./checkReferences/index.js";
import findSuspects from "./findSuspects/index.js";
import parseComponent from "./parseComponent/index.js";
import parseSystem from "./parseSystem/index.js";

const NONE_KNOWN: KnownLists = { enqueues: null, dequeues: null, installs: null };

/** Orders text by code unit, the order every list of the reading is given in. */
function byCodeUnit(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Puts one reading together from the files already read, and never touches the disk. It parses the
 * system and every component, builds the graph, runs the folder, placement, reference and dead-letter
 * checks, collects the known lists (one per broken node, and one with every list null per missing
 * component file, per misplaced component file and per folder that could not be listed), finds the
 * suspects, turns each misplaced file into `misplaced-file` and each unreadable folder into
 * `unreadable-folder`. It also returns every file it was given, as given, the system file first and
 * the components in path order, which puts a component before its parts, each with its key path. The issues are sorted by `file` in code-unit order, and within a file by the
 * order those steps produce them. Files are taken in path order, so the order of the input never
 * changes the result, and no input is changed. Pure.
 */
export default function buildReading({
	system,
	components,
	misplaced,
	unreadableFolders,
}: {
	system: SourceFile;
	components: SourceFile[];
	misplaced: MisplacedFile[];
	unreadableFolders: UnreadableFolder[];
}): Reading {
	const parsedSystem = parseSystem({ source: system });
	const sources = [...components].sort((a, b) => byCodeUnit(a.path, b.path));
	const parsedComponents = sources.map((source) => parseComponent({ source }));
	const nodes = parsedComponents.map(({ node }) => node);
	const graph = buildGraph({ system: parsedSystem.system, nodes });

	const folderIssues = checkFolders({ nodes });
	const strays = [...misplaced].sort((a, b) => byCodeUnit(a.path, b.path));
	const unlisted = [...unreadableFolders].sort((a, b) => byCodeUnit(a.path, b.path));
	const knownLists: KnownLists[] = [
		...parsedComponents.flatMap(({ knownLists: known }) => (known === null ? [] : [known])),
		...folderIssues.filter((issue) => issue.rule === "missing-component-file").map(() => NONE_KNOWN),
		...strays.filter((stray) => stray.type === "component").map(() => NONE_KNOWN),
		...unlisted.map(() => NONE_KNOWN),
	];

	const issues = [
		...parsedSystem.issues,
		...parsedComponents.flatMap(({ issues: found }) => found),
		...unlisted.map((folder) => ({
			kind: "broken-rule" as const,
			rule: "unreadable-folder" as const,
			file: folder.path,
			message: `The folder ${folder.path} could not be listed (${folder.code}), so nothing in it was read.`,
		})),
		...folderIssues,
		...checkPlacement({ nodes }),
		...checkReferences({ graph, unreadableFolders: unlisted }),
		...checkDeadLetters({ graph }),
		...findSuspects({ graph, knownLists }),
		...strays.map((stray) => ({ kind: "broken-rule" as const, rule: "misplaced-file" as const, file: stray.path, message: stray.message })),
	].sort((a, b) => byCodeUnit(a.file, b.file));

	const files: ReadFile[] = [
		{ ...system, keyPath: null },
		...sources.map((source, index) => ({ ...source, keyPath: parsedComponents[index].node.keyPath })),
	];

	return { graph, issues, files };
}
