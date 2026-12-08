import type { ParsedObserverArgs } from "../types/index.js";

const ACTIONS = ["start", "stop", "scan"] as const;

/**
 * Splits the arguments after `observer` into the action word and the arguments after it. Pure: the
 * first word `start`, `stop` or `scan` is the action; anything else, including no word, `--help`
 * and a retired or unknown word, is `usage`.
 */
export default function parseArgs(args: string[]): ParsedObserverArgs {
	const word = args[0];
	const action = ACTIONS.find((name) => name === word);
	if (action === undefined) return { kind: "usage" };
	return { kind: action, rest: args.slice(1) };
}
