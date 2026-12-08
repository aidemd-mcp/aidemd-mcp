import aidePackage from "@/service/install/shared/aidePackage/index.js";
import protocol from "@/service/session/records/shared/protocol/index.js";

/**
 * The usage block `observer start --help` prints and a bad argument list is followed by. Built from
 * the package constants so the global and local launcher forms match the other commands' help, and
 * the port range is read from the protocol's port list so it never drifts from the ports the
 * observer tries.
 */
export default function formatUsage(): string {
	const first = protocol.ports[0];
	const last = protocol.ports[protocol.ports.length - 1];
	return (
		`Usage: ${aidePackage.command} observer start [--detach] [--port <n>] (global)\n` +
		`       npx -y ${aidePackage.name}@<version> observer start [--detach] [--port <n>] (local)\n\n` +
		"Serves the observer (one per machine, every project) on 127.0.0.1 in this terminal until\n" +
		"Ctrl+C or a stop request, or with --detach as a background process, and prints a link to\n" +
		"this project's newest session (the home view if it has none). When an observer already\n" +
		"runs, it starts nothing and prints that observer's link.\n" +
		`Port order: the last recorded port when it is free, then --port <n> or ${protocol.portEnvVar},\n` +
		`then ports ${first} to ${last} in order; a line says so when the observer is not on the port asked for.\n\n` +
		"Exit codes: 0 served and stopped, started in the background, or already running, 1 not started (no port could be bound, a bad port value, or nothing answered), 2 usage.\n"
	);
}
