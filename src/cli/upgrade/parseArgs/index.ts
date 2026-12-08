import type { UpgradeArgs } from "../types/index.js";

const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * Turns the arguments after `upgrade` into a typed request. Pure: `--help` anywhere wins;
 * `--to <version>` (once) takes `latest` or an exact version (`major.minor.patch`, optionally with
 * a prerelease suffix) and no other value, because the value reaches a shell command (npm is a
 * `.cmd` on Windows) and is checked here before any shell sees it; `--in-place` (once) takes no
 * value. Anything else is `invalid` and names the offending argument.
 */
export default function parseArgs(args: string[]): UpgradeArgs {
	if (args.includes("--help")) return { kind: "help" };

	let target: string | undefined;
	let inPlace = false;

	for (let index = 0; index < args.length; index++) {
		const arg = args[index];

		if (arg === "--in-place") {
			if (inPlace) return { kind: "invalid", message: "--in-place was given more than once." };
			inPlace = true;
			continue;
		}

		if (arg !== "--to") return { kind: "invalid", message: `Unknown argument "${arg}".` };

		if (target !== undefined) return { kind: "invalid", message: "--to was given more than once." };
		const value = args[index + 1];
		if (value === undefined || (value !== "latest" && !VERSION.test(value))) {
			return { kind: "invalid", message: "--to takes a version such as 0.27.0, or latest." };
		}
		target = value;
		index++;
	}

	return { kind: "run", target: target ?? "latest", inPlace };
}
