import type { Server } from "node:http";
import protocol from "@/service/session/records/shared/protocol/index.js";
import persistOffSwitch from "@/service/telemetry/consent/persistOffSwitch/index.js";
import readPackageVersion from "@/util/readPackageVersion/index.js";
import createRoot from "@/util/runtimePaths/createRoot/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import bindServer from "./bindServer/index.js";
import createEventStore from "./createEventStore/index.js";
import buildProjectView from "./buildProjectView/index.js";
import createStatusPusher from "./createStatusPusher/index.js";
import createStop from "./createStop/index.js";
import createStreamHub from "./createStreamHub/index.js";
import findRunningObserver from "./findRunningObserver/index.js";
import handleRequest from "./handleRequest/index.js";
import listPorts from "./listPorts/index.js";
import loadPageFiles from "./loadPageFiles/index.js";
import loadToken from "./loadToken/index.js";
import parsePort from "./shared/parsePort/index.js";
import readLastRecord from "./readLastRecord/index.js";
import replaySessions from "./replaySessions/index.js";
import startUsageChecks from "./startUsageChecks/index.js";
import type { ObserverContext, StartResult } from "./types/index.js";
import writeRecord from "./writeRecord/index.js";

/**
 * Starts the one per-user observer, or reports the one that already runs. A start never replaces or
 * stops a running observer, whatever its version: switching versions is stop, then start. The order
 * is the contract: a port outside 1-65535 throws (caller bug); `findRunningObserver` then decides
 * about a running observer (any answering one is returned as `kept`, nothing is bound or read); the
 * app-data root is created, the token loaded (created once per user, reused by every later start),
 * the page files loaded once (this observer serves only these, never re-reading them) and the store,
 * hub, status pusher and context built; the first free port of `listPorts` is bound, the last
 * recorded port first (whatever its pid, so a stopped observer's address comes back and open tabs
 * reconnect), then `port` (none free: `not-started` naming every port tried, no record written); the
 * record, which names the bound port, is published while posts are held; and only then is every
 * project's history replayed, merged with the held posts and opened to reads and the stream. The
 * record is published before the replay because an event recorded mid-replay either sits in a file
 * the replay reads or arrives as a post; the `(sessionId, seq)` dedupe keeps one copy of it.
 * Installs no signal handler and never calls `process.exit`; the caller owns the process lifecycle
 * and calls `stop()`, which keeps the record. An off switch in the observer's environment is
 * written down in the background right after the app-data root exists, and the daily usage send pass
 * runs in the background after the replay and hourly from then on; nothing waits on either, so
 * neither delays a start, a view or the stream.
 */
export default async function startObserver({
	port,
}: {
	/** The preferred port: the first one tried; the rest of the list follows when it is busy. */
	port: number;
}): Promise<StartResult> {
	// 1. A port outside 1-65535 is a caller bug, not a start failure.
	const checked = parsePort({ value: String(port), source: "Observer port", shown: String(port) });
	if (!checked.ok) throw new Error(checked.reason);

	// 2. Single instance: any running observer, whatever its version, is kept; a start replaces nothing.
	const version = readPackageVersion();
	const running = await findRunningObserver();
	if (running !== null) return { outcome: "kept", observer: running };

	// 3. Locate the per-user app-data root and its observer.json.
	const { root, observerFile } = resolveRoot();

	// 4. Create the app-data root (outside every project).
	await createRoot();
	// Never awaited and never rejects (brief commitment 21): a seen telemetry off switch is persisted in the background.
	void persistOffSwitch();

	// 5. Load the one per-user token every request must carry (created on the first start, reused after).
	const token = await loadToken({ root });

	// 5b. Read the page files once, after the single-instance check so a kept start reads nothing.
	const pageFiles = await loadPageFiles();

	// 6. Build the store (holds posts until the replay ends), the hub, the status pusher and the context.
	const store = createEventStore();
	const hub = createStreamHub();
	// The stop is built before the server binds; it is handed the server once bound.
	const { stop, stopped, attach } = createStop({ hub });
	// `port` is the preferred port until step 7 binds one; requests only arrive after that.
	const ctx: ObserverContext = {
		port,
		token,
		version,
		pageFiles,
		store,
		hub,
		statusPusher: createStatusPusher({ rebuild: (key) => buildProjectView({ ctx, projectKey: key }), hub }),
		shutdown: () => void stop(),
		now: () => Date.now(),
	};

	// 7. Walk the port list, the last recorded port first, then `port`, and bind the first free
	// one; no free port writes no observer.json. The per-user runtime root created in step 4 may
	// remain: it lives outside every project and the next start reuses it.
	const last = await readLastRecord({ observerFile });
	const preferred = last === null ? [port] : [last.port ?? Number(new URL(last.address).port), port];
	const handler = handleRequest({ ctx });
	const failures: string[] = [];
	let bound: { server: Server; port: number } | null = null;
	for (const candidate of listPorts({ preferred })) {
		const attempt = await bindServer({ port: candidate, handler });
		if (attempt.kind === "bound") {
			bound = { server: attempt.server, port: candidate };
			break;
		}
		failures.push(`${candidate} (${attempt.reason})`);
	}
	if (bound === null) return { outcome: "not-started", reason: `No port could be bound: ${failures.join(", ")}` };
	const { server } = bound;
	ctx.port = bound.port;
	// Attached from the bind on, so a shutdown request that lands during the replay works.
	attach(server);

	// 8. Publish observer.json so posters find the observer while history replays.
	const address = `http://${protocol.bindHost}:${bound.port}`;
	try {
		await writeRecord({ observerFile, record: { address, port: bound.port, token, pid: process.pid, version: ctx.version } });
	} catch (error) {
		await new Promise<void>((done) => {
			server.close(() => done());
			server.closeAllConnections();
		});
		throw error;
	}

	// 9. Replay history, then merge it with the held posts and open reads and the stream in one turn.
	const sessions = await replaySessions();
	store.finishReplay(sessions);

	// 9b. Start the background usage send pass (one now, then hourly); it ends with the observer.
	const usageChecks = startUsageChecks();
	void stopped.then(() => usageChecks.stop());

	// 10. Hand the caller the stop that closes everything and keeps the record, and the signal
	// that it finished (also when the shutdown request triggered it).
	return { outcome: "started", observer: { address, port: bound.port, token, pid: process.pid, version }, stop, stopped };
}
