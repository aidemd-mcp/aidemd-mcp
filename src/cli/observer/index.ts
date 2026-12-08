import formatUsage from "./formatUsage/index.js";
import parseArgs from "./parseArgs/index.js";
import scan from "./scan/index.js";
import start from "./start/index.js";
import stop from "./stop/index.js";

const EXIT_USAGE = 2;

/**
 * The `aidemd-mcp observer <start|stop|scan>` command group. Parses the action word and hands the
 * rest of the arguments to that action; with no action word, or one that is not an action, it
 * prints the group usage on stderr and returns 2. The dispatcher lazy-loads this file and owns
 * the exit: it returns the exit code and never calls `process.exit`. `entryScript` defaults to the
 * installed entry this process runs from (the hook's rule), so `start --detach` launches the same
 * installed package.
 */
export default async function runObserver({
	args,
	projectRoot,
	entryScript = process.argv[1]!,
}: {
	args: string[];
	projectRoot: string;
	entryScript?: string;
}): Promise<number> {
	const parsed = parseArgs(args);
	if (parsed.kind === "usage") {
		process.stderr.write(formatUsage());
		return EXIT_USAGE;
	}
	if (parsed.kind === "start") return start({ args: parsed.rest, projectRoot, entryScript });
	if (parsed.kind === "stop") return stop({ args: parsed.rest });
	return scan({ args: parsed.rest });
}
