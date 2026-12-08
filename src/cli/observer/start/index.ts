import findRunningObserver from "@/observer/findRunningObserver/index.js";
import resolvePort from "@/observer/resolvePort/index.js";
import buildObserverMessage from "@/observer/shared/buildObserverMessage/index.js";
import describeError from "@/util/describeError/index.js";
import readPackageVersion from "@/util/readPackageVersion/index.js";
import launchObserver from "../../shared/launchObserver/index.js";
import awaitAnswer, { DETACH_TIMEOUT_MS, POLL_INTERVAL_MS } from "./awaitAnswer/index.js";
import buildLink from "./buildLink/index.js";
import formatOlderNote from "./formatOlderNote/index.js";
import formatPortNote from "./formatPortNote/index.js";
import formatUsage from "./formatUsage/index.js";
import parseArgs from "./parseArgs/index.js";
import serve from "./serve/index.js";

const EXIT_OK = 0;
const EXIT_NOT_STARTED = 1;
const EXIT_USAGE = 2;

/**
 * The `observer start` action. Recipe: parse the arguments (help and invalid input exit 2 without
 * starting anything); without `--detach`, `serve` runs in this terminal until Ctrl+C or a stop
 * request. With `--detach`: choose the port (an invalid value exits 1 naming it); when an observer
 * already answers, print its link, the older note and the port note and launch nothing; otherwise
 * launch the foreground `observer start` as a detached process (passing `--port` only when one was
 * given; the child inherits the working folder and environment), wait up to ten seconds for any
 * observer to answer, and print its link, the older note (another start may have won the race) and
 * the port note, or report that nothing answered and exit 1. Never replaces or stops an observer;
 * `--detach` never blocks past the wait. Never calls `process.exit`; the dispatcher owns the exit.
 */
export default async function start({
	args,
	projectRoot,
	entryScript,
}: {
	args: string[];
	projectRoot: string;
	entryScript: string;
}): Promise<number> {
	// 1. Parse the arguments.
	const parsed = parseArgs(args);
	if (parsed.kind === "help") {
		process.stdout.write(formatUsage());
		return EXIT_USAGE;
	}
	if (parsed.kind === "invalid") {
		process.stderr.write(`Error: ${parsed.message}\n${formatUsage()}`);
		return EXIT_USAGE;
	}

	// 2. Foreground: serve in this terminal.
	if (!parsed.detach) return serve({ port: parsed.port, projectRoot });

	// 3. Detached: choose the port the report compares against; an unusable value refuses the start by name.
	const choice = resolvePort({ flagPort: parsed.port });
	if (!choice.ok) {
		process.stderr.write(`${buildObserverMessage({ kind: "not-started", reason: choice.reason })}\n`);
		return EXIT_NOT_STARTED;
	}

	try {
		// 4. An observer already answers: report it and launch nothing.
		const running = await findRunningObserver();
		if (running !== null) {
			process.stdout.write(`${buildObserverMessage({ kind: "already-running", link: await buildLink({ observer: running, projectRoot }) })}\n`);
			printNotes({ version: running.version, requested: choice.port, actual: running.port });
			return EXIT_OK;
		}

		// 5. Launch the foreground command as a detached process and wait for any observer to answer.
		launchObserver({ entryScript, flags: parsed.port === undefined ? [] : ["--port", String(parsed.port)] });
		const observer = await awaitAnswer({ timeoutMs: DETACH_TIMEOUT_MS, intervalMs: POLL_INTERVAL_MS });
		if (observer === null) {
			const seconds = DETACH_TIMEOUT_MS / 1000;
			process.stderr.write(
				`${buildObserverMessage({
					kind: "not-started",
					reason: `no observer answered within ${seconds} seconds; run aidemd-mcp observer start without --detach to see why`,
				})}\n`,
			);
			return EXIT_NOT_STARTED;
		}

		// 6. Report the link of whichever observer answered.
		const link = await buildLink({ observer, projectRoot });
		process.stdout.write(`${buildObserverMessage({ kind: "started", link, note: "in the background" })}\n`);
		printNotes({ version: observer.version, requested: choice.port, actual: observer.port });
		return EXIT_OK;
	} catch (error: unknown) {
		process.stderr.write(`${buildObserverMessage({ kind: "not-started", reason: describeError({ error }) })}\n`);
		return EXIT_NOT_STARTED;
	}
}

/** Prints the older note and the port note after a link line, each only when it has something to say. */
function printNotes({ version, requested, actual }: { version: string; requested: number; actual: number }): void {
	const olderNote = formatOlderNote({ running: version, installed: readPackageVersion() });
	if (olderNote !== null) process.stdout.write(`${olderNote}\n`);
	const portNote = formatPortNote({ requested, actual });
	if (portNote !== null) process.stdout.write(`${portNote}\n`);
}
