import startObserver from "@/observer/index.js";
import resolvePort from "@/observer/resolvePort/index.js";
import buildObserverMessage from "@/observer/shared/buildObserverMessage/index.js";
import describeError from "@/util/describeError/index.js";
import readPackageVersion from "@/util/readPackageVersion/index.js";
import buildLink from "../buildLink/index.js";
import formatOlderNote from "../formatOlderNote/index.js";
import formatPortNote from "../formatPortNote/index.js";
import awaitShutdown from "./awaitShutdown/index.js";

const EXIT_OK = 0;
const EXIT_NOT_STARTED = 1;

/**
 * The foreground body of `observer start`: serves the one per-user observer until Ctrl+C or a stop
 * request. Starts nothing when any observer answers, whatever its version. Recipe: choose the
 * port (`--port`, else `AIDE_OBSERVER_PORT`, else the first port of the list; an invalid value
 * exits 1 naming it), which is only the first port tried: the observer walks on through the list
 * when it is not free; start the observer (a throw is a start failure); then report by outcome.
 * `not-started` prints the reason and exits 1; `kept` prints the running observer's link, a note
 * when it is older than this install and the port note, and exits 0; `started` prints the link,
 * serves until a signal or the observer's own `stopped`, and exits 0. Every link opens the newest
 * session of the project this command ran from, else the home view. Never calls `process.exit`;
 * the dispatcher owns the exit. Writes nothing to the project.
 */
export default async function serve({ port, projectRoot }: { port?: number; projectRoot: string }): Promise<number> {
	// 1. Choose the port; an unusable value refuses the start by name.
	const choice = resolvePort({ flagPort: port });
	if (!choice.ok) {
		process.stderr.write(`${buildObserverMessage({ kind: "not-started", reason: choice.reason })}\n`);
		return EXIT_NOT_STARTED;
	}

	// 2. Start the observer; a throw is a start failure like a busy port.
	let started: Awaited<ReturnType<typeof startObserver>>;
	try {
		started = await startObserver({ port: choice.port });
	} catch (error: unknown) {
		process.stderr.write(`${buildObserverMessage({ kind: "not-started", reason: describeError({ error }) })}\n`);
		return EXIT_NOT_STARTED;
	}

	// 3. Not started (no port on the list could be bound): nothing was written.
	if (started.outcome === "not-started") {
		process.stderr.write(`${buildObserverMessage({ kind: "not-started", reason: started.reason })}\n`);
		return EXIT_NOT_STARTED;
	}

	// 4. The link opens the newest session of this project; a link that cannot be built (a runtime
	// folder inside the project) is a start failure, and an observer this call started is stopped.
	let link: string;
	try {
		link = await buildLink({ observer: started.observer, projectRoot });
	} catch (error: unknown) {
		if (started.outcome === "started") await started.stop();
		process.stderr.write(`${buildObserverMessage({ kind: "not-started", reason: describeError({ error }) })}\n`);
		return EXIT_NOT_STARTED;
	}

	// The observer's port may differ from the one asked for; say so, whatever the cause.
	const portNote = formatPortNote({ requested: choice.port, actual: started.observer.port });

	// 5. An observer already answers: report its link and leave it alone.
	if (started.outcome === "kept") {
		process.stdout.write(`${buildObserverMessage({ kind: "already-running", link })}\n`);
		const olderNote = formatOlderNote({ running: started.observer.version, installed: readPackageVersion() });
		if (olderNote !== null) process.stdout.write(`${olderNote}\n`);
		if (portNote !== null) process.stdout.write(`${portNote}\n`);
		return EXIT_OK;
	}

	// 6. Serve until a signal or the observer's own shutdown, then report.
	process.stdout.write(`${buildObserverMessage({ kind: "started", link, note: "Ctrl+C to stop" })}\n`);
	if (portNote !== null) process.stdout.write(`${portNote}\n`);
	await awaitShutdown({ stop: started.stop, stopped: started.stopped });
	process.stdout.write("Observer stopped\n");
	return EXIT_OK;
}
