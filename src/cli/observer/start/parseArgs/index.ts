import parsePort from "@/observer/shared/parsePort/index.js";
import type { StartArgs } from "../../types/index.js";

/**
 * Turns the arguments after `observer start` into a typed request. Pure: `--help` anywhere wins;
 * `--port <n>` is optional (absent, the run carries no port and the caller resolves it) and must
 * be an integer in 1-65535 when given; `--detach` takes no value. A repeated flag, a `--port`
 * without a value or any other argument (`--kanban` and `--brain` included, which no longer exist)
 * is `invalid` and names the offending argument. Only the space-separated form of `--port` is
 * accepted.
 */
export default function parseArgs(args: string[]): StartArgs {
	if (args.includes("--help")) return { kind: "help" };

	let port: number | undefined;
	let detach = false;

	for (let index = 0; index < args.length; index++) {
		const arg = args[index];

		if (arg === "--detach") {
			if (detach) return { kind: "invalid", message: "--detach was given more than once." };
			detach = true;
			continue;
		}

		if (arg !== "--port") return { kind: "invalid", message: `Unknown argument "${arg}".` };

		const value = args[index + 1];
		if (value === undefined) return { kind: "invalid", message: "--port needs a value." };
		index++;

		if (port !== undefined) return { kind: "invalid", message: "--port was given more than once." };
		const parsed = parsePort({ value, source: "--port", shown: `"${value}"` });
		if (!parsed.ok) return { kind: "invalid", message: parsed.reason };
		port = parsed.port;
	}

	return { kind: "run", detach, ...(port === undefined ? {} : { port }) };
}
