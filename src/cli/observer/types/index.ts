import type { RunningObserver } from "@/observer/types/index.js";

/** What the `observer` group parser found: the action word with the arguments after it, or `usage` when there is none to run. */
export type ParsedObserverArgs = { kind: "start" | "stop" | "scan"; rest: string[] } | { kind: "usage" };

/** The typed request `observer start` parses from its arguments: a run (detached or not, with an optional port), help, or invalid input naming the offender. */
export type StartArgs =
	| { kind: "run"; detach: boolean; port?: number }
	| { kind: "help" }
	| { kind: "invalid"; message: string };

/** The typed request `observer stop` parses from its arguments: a run (with or without `--force`), help, or invalid input naming the offender. */
export type StopArgs = { kind: "run"; force: boolean } | { kind: "help" } | { kind: "invalid"; message: string };

/** What `observer stop` found out: nothing ran, it stopped (or was ended by force), or it is stuck with the reason it could not be ended. */
export type StopOutcome =
	| { kind: "not-running" }
	| { kind: "stopped"; observer: RunningObserver }
	| { kind: "forced"; observer: RunningObserver }
	| { kind: "stuck"; observer: RunningObserver; reason: "timeout" | "refused" | "unconfirmed" | "survived" };

/** What holds one port on the list: nothing, an observer (`version` null when it would not answer our token), or another program. */
export type PortState =
	| { kind: "free" }
	| { kind: "observer"; version: string | null; pid: number | null }
	| { kind: "other" };
