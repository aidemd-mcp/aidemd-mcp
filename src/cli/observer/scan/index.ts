import readLastRecord from "@/observer/readLastRecord/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import formatUsage from "../formatUsage/index.js";
import formatLine from "./formatLine/index.js";
import listScanPorts from "./listScanPorts/index.js";
import probePort from "./probePort/index.js";

const EXIT_OK = 0;
const EXIT_USAGE = 2;

/**
 * The `observer scan` action: reports what holds each port on the list and changes nothing.
 * Recipe: any argument but `--help` prints the group usage and exits 2; the last recorded observer
 * is read whatever its pid (its token lets the probe ask it for its version); every listed port is
 * probed in parallel and printed in list order, one line each, marking the port the record names
 * when the answering process is the record's (or the answer names none); then the note from
 * `listScanPorts`, if any. Exits 0 whatever it finds. Binds nothing, sends no request but GETs,
 * writes nothing, never prints a token and never calls `process.exit`.
 */
export default async function scan({ args }: { args: string[] }): Promise<number> {
	// 1. Scan takes no arguments.
	if (args.length > 0) {
		const help = args.length === 1 && args[0] === "--help";
		(help ? process.stdout : process.stderr).write(help ? formatUsage() : `Error: Unknown argument "${args[0]}".\n${formatUsage()}`);
		return EXIT_USAGE;
	}

	// 2. The record, whatever its pid, names the port and token to look for first.
	const record = await readLastRecord({ observerFile: resolveRoot().observerFile });
	const recordPort = record === null ? null : (record.port ?? Number(new URL(record.address).port));
	const { ports, note } = listScanPorts();

	// 3. Probe every port at once; print in list order.
	const states = await Promise.all(ports.map((port) => probePort({ port, token: record?.token ?? null })));
	ports.forEach((port, index) => {
		const state = states[index]!;
		const isRecorded =
			record !== null && port === recordPort && state.kind === "observer" && (state.pid === null || state.pid === record.pid);
		process.stdout.write(`${formatLine({ port, state, recordPort: isRecorded ? port : null })}\n`);
	});
	if (note !== null) process.stdout.write(`${note}\n`);
	return EXIT_OK;
}
