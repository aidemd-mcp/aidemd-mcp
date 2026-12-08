import type { StopArgs } from "../../types/index.js";

/**
 * Turns the arguments after `observer stop` into a typed request. Pure: `--help` anywhere wins;
 * no arguments is a run; `--force` (once) is a run that may end an observer that will not stop;
 * anything else, a repeated `--force` included, is `invalid` and names the offending argument.
 */
export default function parseArgs(args: string[]): StopArgs {
	if (args.includes("--help")) return { kind: "help" };

	let force = false;
	for (const arg of args) {
		if (arg !== "--force") return { kind: "invalid", message: `Unknown argument "${arg}".` };
		if (force) return { kind: "invalid", message: "--force was given more than once." };
		force = true;
	}
	return { kind: "run", force };
}
